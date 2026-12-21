"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Copy, Plus, RefreshCw, Search, Trash2, Upload, X } from "lucide-react";
import { AppNav } from "@/components/AppNav";
import { StepBar } from "@/components/social/StepBar";
import "./campaigns.css";
import "./editor.css";
import { SADAELS, SADAELS_DAYLIGHT } from "@/lib/social/brands";
import { brandSchema, generationSettingsSchema, projectSchema, type Brand, type Composition, type Product, type Project, type SocialImageModel, formats } from "@/lib/social/schema";
import { createCampaignPieces } from "@/lib/social/campaign-pieces";
import { projectGenerationRequest } from "@/lib/social/project-request";
import { campaignLookImage, campaignLookSource, withCampaignLook } from "@/lib/social/campaign-look";
import { BUILT_IN_DIRECTIONS, type ArtDirection } from "@/lib/social/directions";
import { generationFailureMessage } from "@/lib/social/generation-errors";
import { recoverResultImage } from "@/lib/social/recover-result";
import { collectModelAssets } from "@/lib/social/model-upload";
import { prepareSceneReferences } from "@/lib/social/prepare-scene-references";
import { loadCatalogModel } from "@/lib/social/model-catalog-loader";
import { regenerationSettings } from "@/lib/social/generation";
import { downloadComposition, mediaUrl } from "@/lib/social/composition";
import { CompositionPreview as Preview } from "@/components/social/CompositionPreview";
import { PersonSetup } from "@/components/social/PersonSetup";
import { ArtDirectionSetup } from "@/components/social/ArtDirectionSetup";
import { ReviewWorkspace } from "@/components/social/ReviewWorkspace";
import { artDirectionSettings, campaignWithArtDirection } from "@/lib/social/art-direction";
import { loadArtDirections, upsertArtDirection } from "@/lib/social/art-direction-library";
import { loadDirectionPreviews, saveDirectionPreview, type DirectionPreviews } from "@/lib/social/direction-previews";
import { campaignWorkflow, pieceWorkflow } from "@/lib/social/workflow";
import { FlowProgress } from "@/components/social/FlowProgress";
import { CampaignBoard } from "@/components/social/CampaignBoard";
import { CampaignIdentityBar } from "@/components/social/CampaignIdentityBar";
import { CampaignOptionsDialog } from "@/components/social/CampaignOptionsDialog";
import { CampaignLibrary } from "@/components/social/CampaignLibrary";
import { ApplyDesignDialog } from "@/components/social/ApplyDesignDialog";
import { applyDesignToPieces, undoAppliedDesign, type DesignUndo } from "@/lib/social/design";
import { campaignInfo, sortCampaigns, type Campaign, type CampaignInfo } from "@/lib/social/campaigns";
import { checkpointProject, startGenerationVersion } from "@/lib/social/incremental-edit";
import { compositeProtectedScene } from "@/lib/social/protected-scene";
import { compositeEditRegion } from "@/lib/social/region-edit";
import type { PreparedGenerationRequest } from "@/types/generation";
import { ImageZoom } from "@/components/social/ImageZoom";
import { reviewGenerationAction } from "@/lib/social/review-action";
import { selectGarmentPhoto, updateProjectCasting } from "@/lib/social/casting";
import { exportSession } from "@/lib/social/batch";
import { loadSessionData, saveSessionData } from "@/lib/social/storage";
import { PostEditor } from "@/components/social/PostEditor";
import { loadSocialStorage, loadCampaignLibrary, saveStoredCampaign, deleteStoredCampaign, saveStoredProject, deleteStoredProject, saveStoredBrand, deleteStoredBrand, savePendingProject, clearPendingProject } from "@/lib/social/storage";

type Tab = "products" | "creative" | "export" | "brand" | "projects" | "campaigns";
type Catalog = { products: Product[]; currency: string; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
type Collection = { id: string; title: string };

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data === "object" && data !== null && "error" in data && typeof data.error === "string" ? data.error : "No se pudo completar la solicitud.");
  return data as T;
}

function storeError(message: string) {
  return message.includes("SHOPIFY_") ? "Todavía no hay una tienda conectada. Para ver tus productos hay que cargar las claves de Shopify en la configuración de Lumina." : `No pudimos leer tu tienda. ${message}`;
}

function productPrice(product: Product, currency: string) {
  const price = product.variants.nodes[0]?.price;
  if (!price) return "";
  try { return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: Number(price) % 1 ? 2 : 0 }).format(Number(price)); }
  catch { return `${price} ${currency}`; }
}

async function readAsset(file: File, max = 1_000_000) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > max) throw new Error(`Usá PNG, JPG o WebP de hasta ${Math.round(max / 1_000_000)} MB.`);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("No se pudo leer el archivo.")); reader.readAsDataURL(file);
  });
}

export function SocialStudio() {
  const [tab, setTab] = useState<Tab>("campaigns");
  const [brand, setBrand] = useState<Brand>(SADAELS);
  const [brands, setBrands] = useState<Brand[]>([SADAELS, SADAELS_DAYLIGHT]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [catalog, setCatalog] = useState<Catalog>({ products: [], currency: "", pageInfo: { hasNextPage: false, endCursor: null } });
  const [collections, setCollections] = useState<Collection[]>([]);
  const [search, setSearch] = useState(""), [appliedSearch, setAppliedSearch] = useState("");
  const [collection, setCollection] = useState("");
  const [refresh, setRefresh] = useState(0), [cursor, setCursor] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [product, setProduct] = useState<Product | null>(null), [image, setImage] = useState("");
  const [format, setFormat] = useState<Composition["format"]>("portrait");
  const [contentType, setContentType] = useState("Campaña editorial"), [approach, setApproach] = useState("Automático");
  const [textMode, setTextMode] = useState("none"), [customText, setCustomText] = useState("");
  const [instructions, setInstructions] = useState("");
  const [generationSettings, setGenerationSettings] = useState(() => generationSettingsSchema.parse({ creativeMode: "new-model" }));
  const [refinement, setRefinement] = useState("");
  const [followLook, setFollowLook] = useState(true);
  const [personByProduct, setPersonByProduct] = useState<Record<string, string>>({});
  // Thumbnails that show what each art direction looks like.
  const [directionPreviews, setDirectionPreviews] = useState<DirectionPreviews>({});
  const previewsRef = useRef<DirectionPreviews>({}), previewQueue = useRef(Promise.resolve());
  function storePreview(name: string, src: string, replace: boolean) {
    previewQueue.current = previewQueue.current.then(async () => { const next = await saveDirectionPreview(previewsRef.current, name, src, replace); if (next !== previewsRef.current) { previewsRef.current = next; setDirectionPreviews(next); } }).catch(() => undefined);
  }
  useEffect(() => { let cancelled = false; void loadDirectionPreviews().then(saved => { if (cancelled) return; previewsRef.current = { ...saved, ...previewsRef.current }; setDirectionPreviews(previewsRef.current); }).catch(() => undefined); return () => { cancelled = true; }; }, []);
  const [campaignOptionsOpen, setCampaignOptionsOpen] = useState(false);
  const [preparationStep, setPreparationStep] = useState<"person" | "direction">("person");
  const directionSource = useRef<Project | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false), [generation, setGeneration] = useState<{ id: string; projectId: string; model: SocialImageModel; stage?: "fitting" | "campaign"; localEdit?: NonNullable<Project["generation"]>["localEdit"]; sceneComposite?: NonNullable<Project["generation"]>["sceneComposite"] } | null>(null);
  const [presetUploading, setPresetUploading] = useState(false);
  const reviewAction = project ? reviewGenerationAction(project, refinement, { busy, generating: !!generation, uploading: presetUploading }) : null;
  const [preparingReferencesId, setPreparingReferencesId] = useState<string | null>(null);
  const [startingGeneration, setStartingGeneration] = useState<string | null>(null);
  const studioMounted = useRef(true);
  useEffect(() => { studioMounted.current = true; return () => { studioMounted.current = false; }; }, []);
  const imageGenerating = !!project && (startingGeneration === project.id || generation?.projectId === project.id);
  const [selectedProducts, setSelectedProducts] = useState<Product[]>([]);
  const [garmentPhotos, setGarmentPhotos] = useState<Record<string, string>>({});
  const [batch, setBatch] = useState<Project[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<CampaignInfo | null>(null);
  const [campaignName, setCampaignName] = useState("");
  const [campaignSaveState, setCampaignSaveState] = useState<"saving" | "saved" | "error">("saved");
  const [designSource, setDesignSource] = useState<Project | null>(null);
  const [lastDesignApplication, setLastDesignApplication] = useState<{ campaignId: string; undo: DesignUndo } | null>(null);
  const [generationQueue, setGenerationQueue] = useState<string[]>([]);
  const [sessionReady, setSessionReady] = useState(false);
  const [directions, setDirections] = useState<ArtDirection[]>(BUILT_IN_DIRECTIONS);
  const [directionName, setDirectionName] = useState("");
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const generationLock = useRef(false);
  const storageLock = useRef(false);
  const sessionWrites = useRef<Promise<void>>(Promise.resolve());
  const [storageReady, setStorageReady] = useState(false);
  const visibleBatch = batch.map(piece => project?.id === piece.id ? project : piece);
  const campaignGuide = campaignWorkflow(visibleBatch);
  const projectApproved = !!project && pieceWorkflow(project).phase === "approved";

  useEffect(() => { if (new URLSearchParams(window.location.search).get("vista") === "marca") setTab("brand"); }, []);

  useEffect(() => {
    let stopped = false;
    void Promise.all([loadSocialStorage(), loadSessionData("directions")]).then(async ([local, looks]) => {
      const library = await loadCampaignLibrary();
      if (stopped) return;
      setCampaigns(library.campaigns);
      const pendingCampaign = local.pending && library.campaigns.find(campaign => campaign.projects.some(piece => piece.id === local.pending!.id));
      const active = pendingCampaign || library.campaigns.find(campaign => campaign.id === library.activeCampaignId);
      if (active) { setActiveCampaign(campaignInfo(active)); setBatch(active.projects); }
      setProjects(local.projects); setBrands(local.brands); if (local.brand) setBrand(local.brand);
      setStorageReady(true);
      if (looks) {
        setDirections(loadArtDirections(looks));
      }
      if (local.pending?.generation?.status === "pending") {
        const value = local.pending;
        setProject(value); setProduct(value.product); setImage(value.composition.productImage); setTab("creative");
        setGeneration({ id: value.generation!.taskId, projectId: value.id, model: value.generation!.model, stage: value.generation!.stage, localEdit: value.generation!.localEdit, sceneComposite: value.generation!.sceneComposite });
        setNotice("Retomamos la imagen que estaba en curso. No usa créditos nuevos.");
      }
      setSessionReady(true);
    }).catch(() => setError("No se pudo recuperar la sesión. Las copias guardadas se conservaron."));
    return () => { stopped = true; };
  }, []);

  useEffect(() => {
    if (!project) return;
    setBatch(current => current.some(p => p.id === project.id) ? current.map(p => p.id === project.id ? project : p) : current);
  }, [project]);

  useEffect(() => {
    if (!sessionReady || !activeCampaign || !batch.length) return;
    let cancelled = false;
    // Serialize writes so a slower old snapshot cannot overwrite the latest edit.
    const snapshot: Campaign = { ...activeCampaign, name: activeCampaign.name.trim() || "Campaña sin nombre", projects: batch, updatedAt: new Date().toISOString() };
    sessionWrites.current = sessionWrites.current.catch(() => {}).then(async () => {
      if (!cancelled) setCampaignSaveState("saving");
      await saveStoredCampaign(snapshot);
      setCampaigns(current => sortCampaigns([snapshot, ...current.filter(campaign => campaign.id !== snapshot.id)]));
      if (!cancelled) setCampaignSaveState("saved");
    });
    void sessionWrites.current.catch(() => { if (!cancelled) { setCampaignSaveState("error"); setError("No se pudo guardar la campaña. Descargá tus proyectos antes de cerrar."); } });
    return () => { cancelled = true; };
  }, [activeCampaign, batch, sessionReady]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setCatalogError("");
    const query = new URLSearchParams();
    if (appliedSearch) query.set("search", appliedSearch);
    if (collection) query.set("collection", collection);
    if (cursor) query.set("after", cursor);
    void jsonRequest<Catalog>(`/api/social/catalog?${query}`, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setCatalog((previous) => ({ ...data, products: cursor ? [...previous.products, ...data.products] : data.products }));
    }).catch((e: Error) => { if (!controller.signal.aborted) setCatalogError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [appliedSearch, collection, cursor, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const all: Collection[] = []; let after: string | null = null;
      do {
        const data: { nodes: Collection[]; pageInfo: Catalog["pageInfo"] } = await jsonRequest(`/api/social/catalog?resource=collections${after ? `&after=${encodeURIComponent(after)}` : ""}`, { signal: controller.signal });
        all.push(...data.nodes); after = data.pageInfo.hasNextPage ? data.pageInfo.endCursor : null;
      } while (after && !controller.signal.aborted);
      if (!controller.signal.aborted) setCollections(all);
    })().catch((e: Error) => { if (!controller.signal.aborted) setCatalogError(current => current || e.message); });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!generation) return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const poll = async () => {
      let recoveringResult = false;
      try {
        const task = await jsonRequest<{ status: string; hasImage: boolean; failureReason?: string }>(`/api/social/generations/${encodeURIComponent(generation.id)}?model=${generation.model}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (task.status === "completed") {
          if (!task.hasImage) throw new Error("Magnific terminó sin devolver una imagen.");
          recoveringResult = true;
          setProject(current => current?.id === generation.projectId && current.generation ? { ...current, generation: { ...current.generation, resultAvailable: true, downloadError: undefined } } : current);
          let data = await recoverResultImage(generation.id, generation.model, { signal: controller.signal, onRetry: attempt => setNotice("Reintentando la descarga (" + attempt + " de 3). No usa créditos.") });
          recoveringResult = false;
          let sceneComposite = generation.sceneComposite;
          try {
            if (generation.localEdit) data = await compositeEditRegion(generation.localEdit.sourceImage, data, generation.localEdit.region);
            if (sceneComposite) {
              const backgroundImage = data;
              if (backgroundImage.length > 14_000_000) throw new Error("El fondo supera el tamaño permitido para guardar esta escena. La base aprobada sigue conservada.");
              data = await compositeProtectedScene(sceneComposite.sourceImage, sceneComposite.subjectMask, backgroundImage);
              sceneComposite = { ...sceneComposite, backgroundImage };
            }
          } catch (error) {
            setProject(current => current?.id === generation.projectId && current.generation ? { ...current, generation: { ...current.generation, status: "failed", failureReason: error instanceof Error ? error.message : "No se pudo aplicar la protección de la base." } } : current);
            throw error;
          }
          if (controller.signal.aborted) return;
          setProject((current) => current?.id === generation.projectId ? checkpointProject({ ...current, updatedAt: new Date().toISOString(), generation: { ...current.generation, sceneComposite, taskId: generation.id, model: generation.model, stage: generation.stage ?? current.generation?.stage, status: "completed", resultAvailable: true, downloadError: undefined }, composition: { ...current.composition, generatedImage: data, aiReviewed: false } }) : current);
          setGenerationQueue(current => current.length && generation.stage === "fitting" ? [] : current);
          try { await clearPendingProject(); } catch { /* Download remains available. */ }
          setNotice("Tu imagen está lista."); setGeneration(null);
        } else if (task.status === "failed") {
          setProject((current) => current?.id === generation.projectId ? { ...current, generation: { ...current.generation, taskId: generation.id, model: generation.model, status: "failed", failureReason: task.failureReason } } : current);
          try { await clearPendingProject(); } catch { /* Keep visible failure. */ }
          throw new Error(`${generationFailureMessage(task.failureReason)} ID: ${generation.id}. No se inició otra generación.`);
        } else if (Date.now() - started > 10 * 60_000) throw new Error("La tarea sigue pendiente. Usá Consultar resultado para revisar su estado sin generar otra imagen.");
        else timer = setTimeout(poll, 4000);
      } catch (e) { if (!controller.signal.aborted) { const message = e instanceof Error ? e.message : "No se pudo consultar la tarea. Conservá el ID para recuperarla."; if (recoveringResult) setProject(current => current?.id === generation.projectId && current.generation ? { ...current, generation: { ...current.generation, status: "pending", resultAvailable: true, downloadError: message } } : current); setError(message); setGeneration(null); setGenerationQueue([]); } }
    };
    timer = setTimeout(poll, 1500);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [generation]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const campaignProject = activeCampaign && campaigns.find(campaign => campaign.id === activeCampaign.id)?.projects.find(piece => piece.id === project?.id);
    if (campaignSaveState === "saved" && (!project || campaignProject?.updatedAt === project.updatedAt || projects.some((saved) => saved.id === project.id && saved.updatedAt === project.updatedAt))) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [project, projects, activeCampaign, campaigns, campaignSaveState]);

  useEffect(() => {
    if (!product || project) return;
    const controller = new AbortController();
    const id = product.id;
    void jsonRequest<{ product: Product }>(`/api/social/catalog?product=${encodeURIComponent(id)}`, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      setProduct((current) => current?.id === id ? data.product : current);
      setSelectedProducts(current => current.map(item => item.id === id ? data.product : item));
      setImage((current) => data.product.images.nodes.some((asset) => asset.url === current) ? current : data.product.images.nodes[0]?.url || "");
    }).catch((failure: Error) => { if (!controller.signal.aborted) setNotice(storeError(failure.message)); });
    return () => controller.abort();
  }, [product?.id, Boolean(project)]);

  function chooseProduct(value: Product) {
    setProduct(value); setImage(garmentPhotos[value.id] || value.images.nodes[0]?.url || ""); setProject(null); setEditingProjectId(null); setPreparationStep("person"); directionSource.current = null; setError("");
  }
  function chooseArtProduct(value: Product) {
    if (product && image) setGarmentPhotos(current => ({ ...current, [product.id]: image }));
    setProduct(value); setImage(garmentPhotos[value.id] || value.images.nodes[0]?.url || "");
  }
  function chooseArtPhoto(value: string) { setImage(value); if (product) setGarmentPhotos(current => ({ ...current, [product.id]: value })); }
  function updateComposition(patch: Partial<Composition>) { setProject((current) => current ? { ...current, composition: { ...current.composition, ...patch }, updatedAt: new Date().toISOString() } : null); }

  function openCampaignPiece(value: Project) {
    setProject(value); setProduct(value.product); setImage(value.composition.productImage); setGenerationSettings(value.generationSettings); setFormat(value.composition.format); setBrand(value.brand); setRefinement(""); setTab("creative");
  }
  function continueCurrentWork() {
    if (project && !projectApproved) { setTab("creative"); return; }
    const next = visibleBatch.find(piece => piece.id === campaignGuide.pieceId);
    if (next) openCampaignPiece(next);
    else if (visibleBatch.length) setTab("export");
    else if (product) setTab("creative");
    else setTab("products");
  }
  async function downloadPiece(value: Project) {
    if (!value.composition.generatedImage || value.generation?.status === "pending" || busy || generation) return;
    setBusy(true); setError("");
    try { await downloadComposition(value.composition, value.brand, value.product.title, "png"); setNotice("Imagen descargada."); }
    catch (error) { setError(error instanceof Error ? error.message : "No se pudo descargar esta imagen."); }
    finally { setBusy(false); }
  }
  async function flushCampaign() {
    if (!activeCampaign || !batch.length) { await sessionWrites.current; return; }
    const snapshot: Campaign = {
      ...activeCampaign, name: activeCampaign.name.trim() || "Campaña sin nombre",
      projects: batch.map(piece => project?.id === piece.id ? project : piece), updatedAt: new Date().toISOString(),
    };
    setCampaignSaveState("saving");
    sessionWrites.current = sessionWrites.current.catch(() => {}).then(() => saveStoredCampaign(snapshot));
    await sessionWrites.current;
    setCampaigns(current => sortCampaigns([snapshot, ...current.filter(campaign => campaign.id !== snapshot.id)]));
    setCampaignSaveState("saved");
  }

  async function saveCampaign() {
    if (busy || !sessionReady) return;
    setBusy(true); setError("");
    try { await flushCampaign(); setNotice("Campaña guardada."); }
    catch { setCampaignSaveState("error"); setError("No se pudo guardar la campaña. Conservá tus proyectos antes de cerrar."); }
    finally { setBusy(false); }
  }

  async function storeDesignChanges(pieces: Project[]) {
    if (!activeCampaign) throw new Error("Abrí una campaña para aplicar el diseño.");
    const snapshot: Campaign = { ...activeCampaign, name: activeCampaign.name.trim() || "Campaña sin nombre", projects: pieces, updatedAt: new Date().toISOString() };
    setCampaignSaveState("saving");
    try {
      sessionWrites.current = sessionWrites.current.catch(() => {}).then(() => saveStoredCampaign(snapshot));
      await sessionWrites.current;
      setBatch(pieces);
      setCampaigns(current => sortCampaigns([snapshot, ...current.filter(campaign => campaign.id !== snapshot.id)]));
      setCampaignSaveState("saved");
    } catch (failure) { setCampaignSaveState("error"); throw failure; }
  }

  async function applyCampaignDesign(ids: string[]) {
    if (!designSource || !activeCampaign || !sessionReady || busy || generation || generationQueue.length || storageLock.current) throw new Error("Esperá a que termine la operación actual.");
    storageLock.current = true; setBusy(true); setError("");
    try {
      const pieces = batch.map(piece => piece.id === designSource.id ? designSource : piece);
      const applied = applyDesignToPieces(designSource, pieces, ids, new Date().toISOString());
      await storeDesignChanges(applied.projects);
      setLastDesignApplication({ campaignId: activeCampaign.id, undo: applied.undo });
      setNotice(`Diseño aplicado a ${applied.undo.length} ${applied.undo.length === 1 ? "pieza" : "piezas"}. Podés deshacer la aplicación o ajustar cada una por separado.`);
    } finally { storageLock.current = false; setBusy(false); }
  }

  async function undoCampaignDesign() {
    if (!lastDesignApplication || lastDesignApplication.campaignId !== activeCampaign?.id || busy || generation || generationQueue.length || storageLock.current) return;
    storageLock.current = true; setBusy(true); setError("");
    try {
      const current = batch.map(piece => project?.id === piece.id ? project : piece);
      const restored = undoAppliedDesign(current, lastDesignApplication.undo, new Date().toISOString());
      await storeDesignChanges(restored);
      if (project) setProject(restored.find(piece => piece.id === project.id) || project);
      setLastDesignApplication(null); setNotice("Se recuperaron los diseños anteriores de las piezas.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo deshacer la aplicación del diseño."); }
    finally { storageLock.current = false; setBusy(false); }
  }

  async function deleteCampaign(value: Campaign) {
    if (!sessionReady || busy || generation || generationQueue.length || storageLock.current) return;
    const deletingActive = activeCampaign?.id === value.id;
    const name = deletingActive ? activeCampaign.name.trim() || value.name : value.name;
    if (!window.confirm(`¿Eliminar la campaña "${name}" y sus ${value.projects.length} piezas guardadas en este navegador? Esta acción no se puede deshacer.`)) return;
    storageLock.current = true; setBusy(true); setError("");
    try {
      // Delete after any pending autosave, so an older write cannot restore it.
      const deletion = sessionWrites.current.catch(() => {}).then(() => deleteStoredCampaign(value.id));
      sessionWrites.current = deletion.then(() => {}, () => {});
      const deletedProjectIds = new Set(await deletion);
      setCampaigns(current => current.filter(campaign => campaign.id !== value.id));
      setProjects(current => current.filter(piece => !deletedProjectIds.has(piece.id)));
      if (deletingActive) {
        setActiveCampaign(null); setBatch([]); setSelectedProducts([]); setGarmentPhotos({}); setCampaignName("");
        setDirectionName(""); setInstructions(""); setCampaignSaveState("saved");
      }
      if (deletingActive || project?.sessionId === value.id || value.projects.some(piece => piece.id === project?.id)) {
        setProject(null); setProduct(null); setImage(""); setEditingProjectId(null); setRefinement("");
      }
      setTab("campaigns"); setNotice(`Campaña "${name}" eliminada.`);
    } catch { setError("No se pudo eliminar la campaña. Se conservó la copia guardada; podés reintentar."); }
    finally { storageLock.current = false; setBusy(false); }
  }

  async function openCampaign(value: Campaign) {
    if (busy || generation || generationQueue.length || storageLock.current) return;
    storageLock.current = true; setBusy(true); setError("");
    try {
      await flushCampaign();
      // Flush can include a last editor change that has not reached the library yet.
      const pieces = value.id === activeCampaign?.id ? batch.map(piece => project?.id === piece.id ? project : piece) : value.projects;
      const first = pieces[0];
      setActiveCampaign(value.id === activeCampaign?.id ? activeCampaign : campaignInfo(value));
      setBatch(pieces); setProject(null); setEditingProjectId(null);
      setProduct(first.product); setImage(first.composition.productImage); setFormat(first.composition.format);
      setBrand(first.brand); setGenerationSettings(first.generationSettings); setInstructions(first.creativeBrief);
      setDirectionName(value.directionName); setApproach(value.approach); setContentType(value.contentType);
      setSelectedProducts(pieces.map(piece => piece.product)); setGarmentPhotos(Object.fromEntries(pieces.map(piece => [piece.product.id, piece.composition.productImage]))); setRefinement(""); setTab("export");
    } catch { setCampaignSaveState("error"); setError("No se pudo conservar la campaña actual. No se cambió de campaña."); }
    finally { storageLock.current = false; setBusy(false); }
  }

  async function startNewCampaign() {
    if (busy || generation || generationQueue.length || !sessionReady || storageLock.current) return;
    storageLock.current = true; setBusy(true); setError("");
    try {
      await flushCampaign();
      setActiveCampaign(null); setBatch([]); setProject(null); setProduct(null); setImage("");
      setSelectedProducts([]); setGarmentPhotos({}); setPersonByProduct({}); setEditingProjectId(null); setCampaignName(""); setRefinement("");
      setInstructions(""); setDirectionName(""); setApproach("Automático"); setContentType("Campaña editorial");
      setGenerationSettings(generationSettingsSchema.parse({ creativeMode: "new-model" })); setTextMode("none"); setCustomText(""); setTab("products");
    } catch { setCampaignSaveState("error"); setError("No se pudo guardar la campaña actual. Reintentá antes de crear otra."); }
    finally { storageLock.current = false; setBusy(false); }
  }

  async function openEditor() {
    if (!product || !image || !sessionReady || busy || presetUploading || generation || generationQueue.length) return;
    if (generationSettings.creativeMode !== "garment" && !generationSettings.modelPresetId) { setError("Elegí una persona antes de generar."); return; }
    if (editingProjectId) {
      const source = directionSource.current?.id === editingProjectId ? directionSource.current : batch.find(piece => piece.id === editingProjectId);
      if (source) {
        const edited = campaignWithArtDirection(batch, selectGarmentPhoto(source, image), instructions, generationSettings, directionName);
        setBatch(edited.pieces); setProject(edited.active); setProduct(edited.active.product); setImage(edited.active.composition.productImage); setEditingProjectId(null); directionSource.current = null; setRefinement("");
        if (edited.inCampaign) setActiveCampaign(current => current ? { ...current, directionName, approach, contentType } : null);
        await generatePost(edited.active, undefined, true); return;
      }
    }
    let pieces: Project[];
    try {
      pieces = createCampaignPieces({ products: selectedProducts.length ? selectedProducts : [product], primaryProduct: product, primaryImage: image, photos: garmentPhotos, brand, format, settings: generationSettings, brief: instructions, directionName, contentType, approach, textMode, customText });
      // Each garment can have its own person; the rest keep the campaign's person.
      if (generationSettings.creativeMode !== "garment") pieces = await Promise.all(pieces.map(async piece => { const presetId = personByProduct[piece.product.id]; return presetId && presetId !== piece.generationSettings.modelPresetId ? { ...piece, generationSettings: await loadCatalogModel(piece.generationSettings, presetId) } : piece; }));
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudieron preparar las prendas."); return; }
    const date = pieces[0].createdAt, sessionId = pieces[0].sessionId!;
    const campaign: Campaign = {
      id: sessionId, name: campaignName.trim() || `Campaña ${new Date().toLocaleDateString("es-AR")}`,
      projects: pieces, directionName, approach, contentType, createdAt: date, updatedAt: date,
    };
    setBusy(true); setError("");
    try {
      await flushCampaign();
      sessionWrites.current = sessionWrites.current.catch(() => {}).then(() => saveStoredCampaign(campaign));
      await sessionWrites.current;
      setCampaigns(current => sortCampaigns([campaign, ...current.filter(item => item.id !== campaign.id)]));
      setActiveCampaign(campaignInfo(campaign)); setCampaignSaveState("saved");
      setBatch(pieces); setProject(pieces[0]); setProduct(pieces[0].product); setImage(pieces[0].composition.productImage);
      if (pieces.length > 1) {
        setTab("export"); setRefinement(""); setGenerationQueue(campaignWorkflow(pieces).generateIds);
        setNotice("Creando " + pieces.length + " imágenes, una por prenda.");
      } else {
        setTab("creative"); await generatePost(pieces[0], undefined, true);
      }
    } catch { setCampaignSaveState("error"); setError("No se pudo guardar la nueva campaña. Las campañas anteriores se conservaron."); }
    finally { setBusy(false); }
  }
  async function downloadBatch(zip: boolean) {
    setBusy(true); setError("");
    try { await exportSession(batch.map(p => project?.id === p.id ? project : p), zip); setNotice("Campaña descargada."); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo descargar la campaña."); }
    finally { setBusy(false); }
  }
  // The first finished image of a direction becomes its preview, if it has none yet.
  useEffect(() => { for (const piece of batch) { const name = piece.concept.name, image = piece.composition.generatedImage; if (image && name && name !== "Dirección de la sesión" && !previewsRef.current[name]) storePreview(name, image, false); } }, [batch]);
  function applyDirection(direction: ArtDirection) {
    setInstructions(direction.instructions);
    setApproach(direction.approach);
    setContentType(direction.contentType);
    setDirectionName(direction.name);
    setGenerationSettings(current => artDirectionSettings(current, direction));
  }
  async function createDirection(direction: ArtDirection) {
    const next = upsertArtDirection(directions, direction);
    await saveSessionData("directions", next);
    setDirections(next); applyDirection(direction); setNotice("Dirección de arte guardada.");
    const firstReference = direction.generationSettings?.artReferences[0]?.image;
    if (firstReference) storePreview(direction.name, firstReference, true);
  }
  async function saveDirection(name = directionName) {
    if (!name.trim()) { setError("Escribí un nombre para la dirección de arte."); return; }
    const next = [...directions.filter(d => d.name !== name.trim()), { name: name.trim(), instructions: project?.creativeBrief ?? instructions, approach, contentType, generationSettings: generationSettingsSchema.parse({ creativeMode: "garment", artReferences: (project?.generationSettings ?? generationSettings).artReferences, directionAdjustment: (project?.generationSettings ?? generationSettings).directionAdjustment }) }];
    try { await saveSessionData("directions", next); setDirections(next); setNotice("Estilo guardado."); if (project?.composition.generatedImage) storePreview(name.trim(), project.composition.generatedImage, true); }
    catch { setError("No se pudo guardar la dirección de arte."); }
  }
  async function saveProject(value = project) {
    if (!value || storageLock.current) return false;
    if (!storageReady) { setError("El almacenamiento todavía no está disponible. Descargá el proyecto JSON para conservarlo."); return false; }
    storageLock.current = true; setBusy(true);
    try {
      const parsed = projectSchema.parse(value);
      await saveStoredProject(parsed);
      setProjects((current) => [parsed, ...current.filter((p) => p.id !== parsed.id)]); setError(""); setNotice("Guardado en Creaciones."); return true;
    } catch { setError("No se pudo guardar el proyecto. Revisá el espacio o los permisos del navegador; descargá el JSON como respaldo."); return false; }
    finally { storageLock.current = false; setBusy(false); }
  }
  async function deleteProject(value: Project) {
    if (!storageReady || storageLock.current) return;
    if (!window.confirm(`¿Eliminar "${value.concept.name}" de tus creaciones? Se borrará la copia guardada en este navegador. Esta acción no se puede deshacer.`)) return;
    storageLock.current = true; setBusy(true);
    try {
      await deleteStoredProject(value.id);
      setProjects((current) => current.filter((saved) => saved.id !== value.id)); setError("");
      setNotice("Creación eliminada.");
    } catch { setError("No se pudo eliminar la creación. Probá de nuevo."); }
    finally { storageLock.current = false; setBusy(false); }
  }
  async function exportImage(kind: "png" | "jpeg") {
    if (!project) return;
    setBusy(true); setError("");
    try { await downloadComposition(project.composition, project.brand, `${project.brand.name}-${project.product.title}-${project.concept.name}`, kind); setNotice("Imagen descargada."); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo exportar."); } finally { setBusy(false); }
  }
  async function saveBrand(value = brand) {
    if (!storageReady || storageLock.current) return;
    storageLock.current = true; setBusy(true);
    try { const parsed = brandSchema.parse(value); await saveStoredBrand(parsed); setBrand(parsed); setBrands((current) => current.some((item) => item.id === parsed.id) ? current.map((item) => item.id === parsed.id ? parsed : item) : [...current, parsed]); setError(""); setNotice("Marca guardada."); }
    catch { setError("No se pudo guardar la marca. Revisá los campos y los permisos del navegador."); }
    finally { storageLock.current = false; setBusy(false); }
  }
  async function deleteBrand() {
    if (!storageReady || storageLock.current || generation) return;
    if (!window.confirm(`¿Eliminar "${brand.name}"? Tus campañas conservan su copia. Los cambios sin guardar se pierden.`)) return;
    storageLock.current = true; setBusy(true);
    try {
      const remaining = await deleteStoredBrand(brand.id);
      setBrands(remaining); setBrand(remaining[0]); setError("");
      setNotice("Marca eliminada.");
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudo eliminar la marca."); }
    finally { storageLock.current = false; setBusy(false); }
  }
  function selectBrand(id: string, inEditor = false) {
    const selected = brands.find((item) => item.id === id);
    if (!selected) return;
    setBrand(selected);
    if (inEditor) setProject((current) => current ? { ...current, brand: { ...selected }, composition: { ...current.composition, font: selected.typography, ...(!current.composition.generatedImage ? { background: current.composition.layout === "detail" ? selected.colors[2] || "#eee9df" : selected.colors[0], textColor: current.composition.layout === "detail" ? selected.colors[0] : selected.colors[2] || "#eee9df" } : {}), logoVisible: current.composition.logoVisible && Boolean(selected.logo) }, updatedAt: new Date().toISOString() } : null);
  }
  function brandSelector(inEditor = false) {
    const selected = inEditor && project ? project.brand : brand;
    return <label>Marca<select disabled={!storageReady || busy || !!generation} value={selected.id} onChange={(event) => selectBrand(event.target.value, inEditor)}>{!brands.some((item) => item.id === selected.id) && <option value={selected.id}>{selected.name} (del proyecto)</option>}{brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>;
  }
  /** Prepares the references of one piece and starts its image. Changes no screen state, so several pieces can be sent one after another. */
  async function submitScene(value: Project, pieces: Project[], requestedChange: string | undefined, newScene: boolean, onPrepared: () => boolean = () => true) {
    const requestSettings = value.generationSettings.modelPresetId ? await loadCatalogModel(value.generationSettings, value.generationSettings.modelPresetId, { reuseValidatedIdentity: false }) : regenerationSettings(value.generationSettings);
    // A new scene follows the look of an image already made for this campaign. Adjustments start from their own image.
    const isAdjustment = !newScene && !!requestedChange?.trim() && !!value.composition.generatedImage;
    const pieceIndex = pieces.findIndex(piece => piece.id === value.id);
    const lookSource = followLook && !isAdjustment && pieceIndex >= 0 ? campaignLookSource(pieces, value.id) : null;
    const lookImage = lookSource ? await campaignLookImage(lookSource.composition.generatedImage!).catch(() => null) : null;
    const sentSettings = lookSource && lookImage ? withCampaignLook(requestSettings, lookImage, lookSource.product.title) : requestSettings;
    const { adjustment, editSource, plan: requestPlan, input } = projectGenerationRequest(value, sentSettings, { newScene, refinement: requestedChange });
    const modelAssets = await collectModelAssets(requestPlan.referenceImages);
    const preparedReferences = await prepareSceneReferences(requestPlan.referenceImages, requestPlan.preparationPolicy, modelAssets);
    if (!onPrepared()) return null;
    const task = await jsonRequest<{ requestPreview?: PreparedGenerationRequest; taskId: string; stage: "campaign"; model: SocialImageModel; productReferenceCount: number; totalProductImages: number }>("/api/social/generations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, variation: Math.max(0, pieceIndex), requestId: crypto.randomUUID(), modelAssets, preparedReferences }),
    });
    const pending: Project = { ...startGenerationVersion(value, { localEdit: editSource && requestSettings.editRegion ? { sourceImage: editSource.image, region: requestSettings.editRegion } : undefined, requestPreview: task.requestPreview, taskId: task.taskId, stage: "campaign", model: task.model, productReferenceCount: task.productReferenceCount, totalProductImages: task.totalProductImages, status: "pending" }, { instruction: adjustment, newScene }), generationSettings: requestSettings };
    return { pending, requestSettings, task };
  }

  // Pieces sent ahead: once the campaign has its look, the rest of the images start together and are made at the same time.
  const aheadIds = useRef(new Set<string>()), aheadTried = useRef(new Set<string>());
  const [aheadTick, setAheadTick] = useState(0);
  async function submitAhead(ids: string[]) {
    const pieces = visibleBatch;
    ids.forEach(id => { aheadIds.current.add(id); aheadTried.current.add(id); });
    setNotice(`Enviamos ${ids.length} imágenes juntas para que se creen al mismo tiempo.`);
    for (const id of ids) {
      const value = pieces.find(piece => piece.id === id);
      try {
        if (value && studioMounted.current && pieceWorkflow(value).phase === "scene-needed") {
          const submitted = await submitScene(value, pieces, "", true);
          if (submitted) setBatch(current => current.map(piece => piece.id === id ? submitted.pending : piece));
        }
      } catch { /* This piece is made later, one at a time, and shows its own error then. */ }
      finally { aheadIds.current.delete(id); setAheadTick(tick => tick + 1); }
    }
  }

  async function generatePost(value = project, correction?: string, newScene = false, refinementOverride?: string) {
    if (!value || generationLock.current || generation || presetUploading) return;
    if (value.generation?.status === "pending" && !(newScene && value.generation.resultAvailable && value.generation.downloadError)) {
      setProject(value); setGeneration({ id: value.generation.taskId, projectId: value.id, model: value.generation.model, stage: value.generation.stage, localEdit: value.generation.localEdit, sceneComposite: value.generation.sceneComposite });
      setNotice("Consultando el resultado. No usa créditos."); return;
    }
    generationLock.current = true; setStartingGeneration(value.id); setPreparingReferencesId(value.id); setBusy(true); setError("");
    try {
      const submitted = await submitScene(value, visibleBatch, refinementOverride ?? correction ?? refinement, newScene, () => { if (!studioMounted.current) return false; setPreparingReferencesId(null); return true; });
      if (!submitted) return;
      const { pending, requestSettings, task } = submitted;
      setProject(current => current?.id === value.id ? { ...current, previousVersions: pending.previousVersions, version: pending.version, updatedAt: pending.updatedAt, generationSettings: requestSettings, generation: pending.generation, composition: { ...current.composition, aiReviewed: false } } : pending);
      setGeneration({ id: task.taskId, projectId: value.id, model: task.model, stage: "campaign", localEdit: pending.generation?.localEdit }); setRefinement("");
      try { await savePendingProject(pending); } catch { setNotice("La tarea " + task.taskId + " se inició. Conservá esta página: no se pudo guardar su estado pendiente."); }
    } catch (failure) { setGenerationQueue([]); setError(failure instanceof Error ? failure.message : "No se pudo crear la composición. No se reintentó automáticamente."); }
    finally { generationLock.current = false; setStartingGeneration(null); setPreparingReferencesId(null); setBusy(false); }
  }

  // Keep one API task active at a time; stop the queue on any generation failure.
  useEffect(() => {
    if (!generationQueue.length || busy || generation || generationLock.current) return;
    // Wait while this piece is still being sent ahead.
    if (aheadIds.current.has(generationQueue[0])) return;
    const timer = setTimeout(() => {
      const next = batch.find(piece => piece.id === generationQueue[0]);
      const fresh = generationQueue.filter(id => !aheadTried.current.has(id) && batch.some(piece => piece.id === id && pieceWorkflow(piece).phase === "scene-needed"));
      if (fresh.length >= 2 && fresh[0] === generationQueue[0] && (!followLook || campaignLookSource(visibleBatch, ""))) { void submitAhead(fresh); return; }
      setGenerationQueue(current => current.slice(1));
      if (next && pieceWorkflow(next).phase === "scene-needed") void generatePost(next, undefined, true);
      else if (next?.generation?.status === "pending") void generatePost(next);
    }, 0);
    return () => clearTimeout(timer);
    // The queue advances only after the active task and its persisted batch update settle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generationQueue, busy, generation, batch, aheadTick]);

  function queueBatch() {
    if (busy || generation || generationQueue.length) return;
    const next = campaignWorkflow(visibleBatch);
    if (next.kind !== "generate") {
      setNotice(next.description);
      const piece = visibleBatch.find(piece => piece.id === next.pieceId);
      if (piece) openCampaignPiece(piece);
      return;
    }
    setRefinement(""); setGenerationQueue(next.generateIds); setTab("export");
  }

  function projectJson() {
    if (!project) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `social-${project.id}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importProject(file: File) {
    try {
      if (file.size > 150_000_000) throw new Error("El proyecto supera 150 MB.");
      const value = projectSchema.parse(JSON.parse(await file.text()));
      setProject({ ...value, id: crypto.randomUUID() }); setProduct(value.product); setImage(value.composition.productImage); setTab("creative"); setNotice("Proyecto importado. Guardalo para conservarlo.");
    } catch { setError("El archivo no es un proyecto de Lumina."); }
  }

  const generating = !!generation || !!startingGeneration || generationQueue.length > 0;
  const inBatch = (id?: string | null) => !!id && batch.some(piece => piece.id === id);
  const editing = tab === "creative" && projectApproved;
  // Una creación suelta no pertenece a la campaña abierta: no mostramos su nombre ni volvemos a ella.
  const looseId = tab === "creative" ? project?.id ?? editingProjectId : null;
  const loose = !!looseId && !inBatch(looseId);
  const named = activeCampaign && !loose ? activeCampaign : null;
  const leavePiece = () => { setError(""); setTab(loose ? "projects" : batch.length ? "export" : "campaigns"); };
  const toGallery = tab === "creative" && !loose && batch.length > 1;
  const canStepBack = !activeCampaign && !project && !editingProjectId && !busy && !generating && !presetUploading;
  const resumable = generating ? { title: "Creando tus imágenes", detail: project?.product.title || activeCampaign?.name || "", action: "Ver", working: true }
    : !activeCampaign && (project || editingProjectId || selectedProducts.length) ? { title: project ? project.concept.name || "Creación abierta" : campaignName || "Campaña sin terminar", detail: project ? project.product.title : `${selectedProducts.length || 1} ${selectedProducts.length > 1 ? "prendas elegidas" : "prenda elegida"}`, action: "Continuar", working: false } : null;
  function goTo(section: "campaigns" | "brand") {
    setError(""); setTab(section);
    window.history.replaceState(window.history.state, "", section === "brand" ? "/?vista=marca" : "/");
  }
  function toggleProduct(value: Product) {
    const chosen = selectedProducts.some(item => item.id === value.id);
    if (!chosen && !value.images.nodes.length) { setNotice("Este producto no tiene fotos en la tienda."); return; }
    if (!chosen && selectedProducts.length >= 20) { setNotice("Podés elegir hasta 20 prendas por campaña."); return; }
    setSelectedProducts(items => chosen ? items.filter(item => item.id !== value.id) : [...items, value]);
  }
  function openCreation(value: Project) { setProject(value); setProduct(value.product); setImage(value.composition.productImage); setEditingProjectId(null); setTab("creative"); }

  return <div className="social-shell">
    <AppNav current={tab === "brand" ? "brand" : "campaigns"} onSection={goTo} />
    {(error || notice) && <div className="toasts">
      {error && <div className="toast is-error" role="alert"><CircleAlert size={17} /><span>{error}</span><button type="button" className="icon-btn" aria-label="Cerrar error" onClick={() => setError("")}><X size={16} /></button></div>}
      {notice && <div className="toast" role="status"><span>{notice}</span><button type="button" className="icon-btn" aria-label="Cerrar aviso" onClick={() => setNotice("")}><X size={16} /></button></div>}
    </div>}
    <main className={`page ${["products", "creative", "export"].includes(tab) ? "is-flow" : ""}`}>
      {(tab === "campaigns" || tab === "projects") && <>
        <header className="page-head"><div><span className="eyebrow">{brand.name}{sessionReady && ` · ${tab === "campaigns" ? `${campaigns.length} ${campaigns.length === 1 ? "campaña" : "campañas"}` : `${projects.length} ${projects.length === 1 ? "creación" : "creaciones"}`}`}</span><h1>{tab === "campaigns" ? "Tus campañas" : "Tus creaciones"}</h1></div>
          {tab === "campaigns" ? campaigns.length > 0 && <button type="button" className="social-primary" disabled={busy || generating || !sessionReady} onClick={() => void startNewCampaign()}><Plus size={16} />Nueva campaña</button>
            : <label className="btn file-btn"><Upload size={16} />Importar proyecto<input type="file" accept="application/json,.json" onChange={event => { const file = event.target.files?.[0]; if (file) void importProject(file); event.target.value = ""; }} /></label>}
        </header>
        <div className="text-tabs home-tabs" role="group" aria-label="Qué ver">{([["campaigns", "Campañas"], ["projects", "Creaciones"]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      </>}

      {tab === "campaigns" && <CampaignLibrary campaigns={campaigns} ready={sessionReady} busy={busy || generating} activeId={activeCampaign?.id} pending={resumable} onResume={continueCurrentWork} onOpen={value => void openCampaign(value)} onCreate={() => void startNewCampaign()} onDelete={value => void deleteCampaign(value)} />}

      {tab === "projects" && (!storageReady ? <div className="empty" role="status"><p>Abriendo tus creaciones…</p></div> : projects.length ? <div className="piece-grid">{projects.map(value => { const preview = <Preview composition={value.composition} brand={value.brand} showTools={false} />; return <article key={value.id}>
        <div className="piece-image">{value.composition.generatedImage ? <ImageZoom src={value.composition.generatedImage} alt={value.product.title}>{preview}</ImageZoom> : preview}</div>
        <h3>{value.concept.name || value.product.title}</h3><small>{value.product.title} · {new Date(value.updatedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}</small>
        <div className="piece-actions"><button type="button" disabled={!!generation} onClick={() => openCreation(value)}>Abrir</button><button type="button" className="icon-btn" aria-label={`Duplicar ${value.concept.name}`} title="Duplicar" disabled={!!generation} onClick={() => { openCreation({ ...value, id: crypto.randomUUID(), createdAt: new Date().toISOString() }); setNotice("Abriste una copia. Guardala para conservarla."); }}><Copy size={15} /></button><button type="button" className="icon-btn" aria-label={`Eliminar ${value.concept.name}`} title="Eliminar" disabled={busy || !!generation} onClick={() => void deleteProject(value)}><Trash2 size={15} /></button></div>
      </article>; })}</div> : <div className="empty"><h2>Todavía no hay creaciones</h2><p>Las piezas que guardes desde el editor quedan acá.</p></div>)}

      {["products", "creative", "export"].includes(tab) && !editing && <>
        <CampaignIdentityBar name={loose ? project?.concept.name || product?.title || "Creación" : named?.name || campaignName || "Nueva campaña"} state={named ? campaignSaveState : undefined} disabled={busy || !sessionReady} backLabel={toGallery ? "Todas las imágenes" : loose ? "Creaciones" : "Campañas"} onBack={toGallery || loose ? leavePiece : () => goTo("campaigns")}
          onConfigure={!named && !loose ? () => setCampaignOptionsOpen(true) : undefined} onRename={named ? name => { setCampaignSaveState("saving"); setActiveCampaign(current => current ? { ...current, name } : null); } : undefined} onSave={() => void saveCampaign()} />
        <FlowProgress current={tab === "products" ? "garments" : tab === "export" ? campaignGuide.step : project ? pieceWorkflow(project).step : preparationStep} onStep={canStepBack ? step => { if (step === "garments") setTab("products"); else setPreparationStep("person"); } : undefined} />
      </>}

      {tab === "products" && <section className="garment-step">
        <div className="step-head"><h2>¿Qué prendas van en la campaña?</h2>
          <div className="catalog-tools"><form role="search" className="field-search" onSubmit={event => { event.preventDefault(); if (search === appliedSearch) return; setCursor(null); setCatalog(current => ({ ...current, products: [] })); setAppliedSearch(search); }}><Search size={16} /><input type="search" enterKeyHint="search" aria-label="Buscar productos" placeholder="Buscar" value={search} onChange={event => setSearch(event.target.value)} maxLength={150} /></form>
            {collections.length > 0 && <select className="field-select" aria-label="Filtrar por colección" value={collection} onChange={event => { setCollection(event.target.value); setCursor(null); setCatalog(current => ({ ...current, products: [] })); }}><option value="">Todas las colecciones</option>{collections.map(value => <option key={value.id} value={value.id}>{value.title}</option>)}</select>}
            <button type="button" className="icon-btn" aria-label="Actualizar catálogo" title="Actualizar catálogo" disabled={loading} onClick={() => { setCursor(null); setRefresh(value => value + 1); }}><RefreshCw size={16} className={loading ? "spin" : ""} /></button></div>
        </div>
        {catalogError && <div className="alert-line" role="alert"><CircleAlert size={16} /><span>{storeError(catalogError)}</span></div>}
        {loading && !catalog.products.length ? <div className="product-grid" role="status" aria-label="Cargando productos">{Array.from({ length: 8 }, (_, index) => <div className="product-skeleton" key={index} aria-hidden="true"><i /><span /></div>)}</div>
          : <div className="product-grid">{catalog.products.map(value => { const chosen = selectedProducts.some(item => item.id === value.id); return <button type="button" className="product-card" key={value.id} disabled={!!generation} aria-pressed={chosen} onClick={() => toggleProduct(value)}><span className="product-photo">{value.images.nodes[0] ? <img loading="lazy" src={mediaUrl(value.images.nodes[0].url)} alt="" /> : <small>Sin foto</small>}<i aria-hidden="true">{chosen && <Check size={14} />}</i></span><strong>{value.title}</strong><small>{productPrice(value, catalog.currency)}</small></button>; })}</div>}
        {!loading && !catalog.products.length && !catalogError && <div className="empty"><h2>No encontramos productos</h2><p>{catalog.pageInfo.hasNextPage ? "Cargá más productos para seguir buscando." : "Probá con otra búsqueda."}</p></div>}
        {catalog.pageInfo.hasNextPage && <button type="button" className="btn load-more" disabled={loading} onClick={() => setCursor(catalog.pageInfo.endCursor)}>{loading ? "Cargando…" : "Cargar más"}</button>}
        <StepBar summary={<>{selectedProducts.length > 0 && <div className="picked">{selectedProducts.map(item => <button type="button" key={item.id} title={`Quitar ${item.title}`} aria-label={`Quitar ${item.title}`} disabled={!!generation} onClick={() => toggleProduct(item)}><img src={mediaUrl(item.images.nodes[0]?.url || "")} alt="" /><X size={14} aria-hidden="true" /></button>)}</div>}<div><strong role="status">{selectedProducts.length ? `${selectedProducts.length} ${selectedProducts.length === 1 ? "prenda" : "prendas"}` : "Elegí al menos una prenda"}</strong><span>Formato {formats[format].label.split(" · ")[0].toLowerCase()} · <button type="button" className="text-link" onClick={() => setCampaignOptionsOpen(true)}>Cambiar</button></span></div></>}>
          <button type="button" className="social-primary" disabled={!selectedProducts.length || busy || generating || !sessionReady} onClick={() => { chooseProduct(selectedProducts[0]); setTab("creative"); }}>Continuar</button>
        </StepBar>
      </section>}

      {tab === "creative" && product && <>
        {!project && preparationStep === "person" && <PersonSetup assignments={personByProduct} onAssignments={setPersonByProduct} products={selectedProducts.length ? selectedProducts : [product]} format={format} settings={generationSettings} disabled={busy || !!generation || !sessionReady} uploading={presetUploading} onChange={setGenerationSettings} onUploading={setPresetUploading} onError={setError} onBack={() => setTab("products")} onContinue={() => setPreparationStep("direction")} />}
        {!project && preparationStep === "direction" && <ArtDirectionSetup products={selectedProducts} photos={garmentPhotos} onProduct={chooseArtProduct} brand={brand} product={product} productCount={editingProjectId && !inBatch(editingProjectId) ? 1 : selectedProducts.length || 1} image={image} format={format} instructions={instructions} directionName={directionName} directions={directions} settings={generationSettings} disabled={busy || !!generation || presetUploading || !sessionReady} editing={!!editingProjectId} previews={directionPreviews} onCreateDirection={createDirection} onDirection={applyDirection} onChange={setGenerationSettings} onError={setError} onImage={chooseArtPhoto} onBack={() => { if (editingProjectId && directionSource.current) { setProject(directionSource.current); setGenerationSettings(directionSource.current.generationSettings); setInstructions(directionSource.current.creativeBrief); setDirectionName(directionSource.current.concept.name); setEditingProjectId(null); directionSource.current = null; } else setPreparationStep("person"); }} onPrepare={() => void openEditor()} />}
        {project && !projectApproved && <ReviewWorkspace key={project.id} project={project} disabled={busy || !!generation || presetUploading} generating={imageGenerating} preparing={preparingReferencesId === project.id} refinement={refinement} action={reviewAction!} onRefinement={setRefinement} onGenerate={instruction => void generatePost(project, undefined, false, instruction)} onRegenerateScene={() => { setRefinement(""); void generatePost(project, undefined, true); }} onApprove={() => { updateComposition({ aiReviewed: true }); }} onDirection={() => { directionSource.current = project; setEditingProjectId(project.id); setGenerationSettings(project.generationSettings); setInstructions(project.creativeBrief); setDirectionName(project.concept.name); setBrand(project.brand); setFormat(project.composition.format); setRefinement(""); setPreparationStep("direction"); setProject(null); }} onProject={next => { setProject(next); setGenerationSettings(next.generationSettings); }} onSettingsChange={next => { setGenerationSettings(next); setProject(current => current ? updateProjectCasting(current, next) : current); }} onUploading={setPresetUploading} onConsult={() => setGeneration({ id: project.generation!.taskId, projectId: project.id, model: project.generation!.model, stage: project.generation!.stage, localEdit: project.generation!.localEdit, sceneComposite: project.generation!.sceneComposite })} onError={setError} />}
        {project && projectApproved && <PostEditor onApplyDesign={activeCampaign && batch.length > 1 && inBatch(project.id) ? () => setDesignSource(project) : undefined} onUndoAppliedDesign={lastDesignApplication && lastDesignApplication.campaignId === activeCampaign?.id ? () => void undoCampaignDesign() : undefined} backLabel={loose ? "Creaciones" : "Campaña"} autosave={named ? campaignSaveState : undefined} brandControl={brandSelector(true)} key={project.id} project={project} busy={busy} generating={Boolean(generation)} refinement={refinement} savedAt={projects.find((value) => value.id === project.id)?.updatedAt} onRefinement={setRefinement} onComposition={updateComposition} onProject={(patch) => setProject((current) => current ? { ...current, ...patch, updatedAt: new Date().toISOString() } : null)} onGenerate={() => { updateComposition({ aiReviewed: false }); void generatePost(); }} onBack={leavePiece} onSave={() => saveProject()} onExport={exportImage} onProjectDownload={projectJson} onBackgroundUpload={async (file) => { try { updateComposition({ backgroundImage: await readAsset(file, 3_000_000) }); } catch (failure) { setError((failure as Error).message); } }} onNotice={setNotice} onError={setError} />}
      </>}

      {tab === "export" && visibleBatch.length > 0 && <CampaignBoard lookName={visibleBatch.length > 1 ? campaignLookSource(visibleBatch, "")?.product.title : undefined} followLook={followLook} onFollowLook={setFollowLook} pieces={visibleBatch} activeId={project?.id} busy={busy} generating={!!generation || !!startingGeneration} queued={generationQueue.length} sessionReady={sessionReady} directionName={directionName} onDirectionName={setDirectionName} onOpen={openCampaignPiece} onGenerate={queueBatch} onStop={() => setGenerationQueue([])} onDownload={zip => void downloadBatch(zip)} onDownloadPiece={piece => void downloadPiece(piece)} onSaveDirection={name => void saveDirection(name)} />}
      {tab === "export" && lastDesignApplication && lastDesignApplication.campaignId === activeCampaign?.id && <p className="design-undo">Copiaste el diseño a {lastDesignApplication.undo.length} {lastDesignApplication.undo.length === 1 ? "imagen" : "imágenes"}. <button type="button" className="text-link" disabled={busy || generating} onClick={() => void undoCampaignDesign()}>Deshacer</button></p>}

      {tab === "brand" && <section className="brand-page">
        <header className="page-head"><div><span className="eyebrow">Marca</span><h1>{brand.name || "Sin nombre"}</h1></div>
          <div className="step-head-actions"><button type="button" className="btn" disabled={!storageReady || busy} onClick={() => void saveBrand({ ...brand, id: crypto.randomUUID(), name: `${brand.name.slice(0, 85)} (copia)` })}><Copy size={15} />Duplicar</button><button type="button" className="social-primary" disabled={busy || !storageReady} onClick={() => void saveBrand()}>Guardar</button></div></header>
        <div className="form-grid">
          {brands.length > 1 && <div className="wide">{brandSelector()}</div>}
          <label>Nombre<input value={brand.name} maxLength={100} onChange={event => setBrand({ ...brand, name: event.target.value })} /></label>
          <label>Tipografía de los textos<select value={brand.typography} onChange={event => setBrand({ ...brand, typography: event.target.value as Brand["typography"] })}><option>Arial</option><option>Georgia</option><option>Times New Roman</option></select></label>
          <fieldset><legend>Colores</legend><div className="palette">{brand.colors.map((color, index) => <label key={index}><input type="color" aria-label={`Color ${index + 1}`} value={color} onChange={event => setBrand({ ...brand, colors: brand.colors.map((value, i) => i === index ? event.target.value : value) })} />{color}</label>)}</div></fieldset>
          <fieldset><legend>Logo</legend><div className="logo-field">{brand.logo && <img src={brand.logo} alt="Logo de la marca" />}<label className="btn file-btn"><Upload size={15} />{brand.logo ? "Cambiar" : "Subir logo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) try { const logo = await readAsset(file); setBrand(current => ({ ...current, logo })); } catch (failure) { setError((failure as Error).message); } }} /></label>{brand.logo ? <button type="button" className="text-link" onClick={() => setBrand({ ...brand, logo: null })}>Quitar</button> : <small>PNG, JPG o WebP, hasta 1 MB</small>}</div></fieldset>
          <label className="wide">Descripción<textarea rows={3} value={brand.description} onChange={event => setBrand({ ...brand, description: event.target.value })} /></label>
          <label className="wide">Tono de voz<textarea rows={3} value={brand.tone} onChange={event => setBrand({ ...brand, tone: event.target.value })} /></label>
          <label className="wide">Qué evitar<textarea rows={3} value={brand.prohibited} onChange={event => setBrand({ ...brand, prohibited: event.target.value })} /></label>
        </div>
        {brands.length > 1 && <button type="button" className="text-link danger" disabled={!storageReady || busy || !!generation} onClick={() => void deleteBrand()}><Trash2 size={14} />Eliminar esta marca</button>}
      </section>}

      <CampaignOptionsDialog open={campaignOptionsOpen} onOpenChange={setCampaignOptionsOpen} name={campaignName} onName={setCampaignName} format={format} onFormat={setFormat} brandControl={brandSelector()} disabled={busy || !!generation} />
      {designSource && <ApplyDesignDialog source={designSource} targets={batch.filter(piece => piece.id !== designSource.id)} busy={busy || generating} onClose={() => setDesignSource(null)} onApply={applyCampaignDesign} />}
    </main>
  </div>;
}
