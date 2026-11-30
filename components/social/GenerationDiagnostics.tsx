"use client";
import { useEffect, useState } from "react";
import { generationRequestPreviewSchema, type Project } from "@/lib/social/schema";
import { collectModelAssets } from "@/lib/social/model-upload";
import { prepareSceneReferences } from "@/lib/social/prepare-scene-references";
import { loadCatalogModel } from "@/lib/social/model-catalog-loader";
import { referencePlan, regenerationSettings } from "@/lib/social/generation";
import type { PreparedGenerationRequest } from "@/types/generation";
import { ImageZoom } from "./ImageZoom";
export function GenerationDiagnostics({ project, refinement, disabled, onError }: { project: Project; refinement: string; disabled: boolean; onError: (message: string) => void }) {
  const [loading, setLoading] = useState(false), [preview, setPreview] = useState<PreparedGenerationRequest | null>(null);
  useEffect(() => { setPreview(null); }, [project, refinement]);
  const displayed = preview || project.generation?.requestPreview;
  async function inspect() {
    setLoading(true);
    try {
      const settings = project.generationSettings.modelPresetId ? await loadCatalogModel(project.generationSettings, project.generationSettings.modelPresetId, { reuseValidatedIdentity: false }) : regenerationSettings(project.generationSettings);
      const editSource = refinement.trim() && project.composition.generatedImage ? { image: project.composition.generatedImage, productId: project.product.id, presetId: settings.modelPresetId ?? null, stage: "campaign" as const } : undefined;
      const plan = referencePlan(project.product, project.composition.productImage, settings, editSource);
      const modelAssets = await collectModelAssets(plan.referenceImages);
      const preparedReferences = await prepareSceneReferences(plan.referenceImages, plan.preparationPolicy, modelAssets);
      const response = await fetch("/api/social/generations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ previewOnly: true, requestId: crypto.randomUUID(), productId: project.product.id, imageUrl: project.composition.productImage, brand: { name: project.brand.name, description: project.brand.description, direction: "", prohibited: project.brand.prohibited, instructions: "" }, format: project.composition.format, layout: project.composition.layout, brief: project.creativeBrief, refinement, generationSettings: settings, editSource, modelAssets, preparedReferences }) });
      const result = await response.json() as { error?: string; requestPreview?: unknown }; if (!response.ok) throw new Error(result.error || "No se pudieron preparar las referencias.");
      setPreview(generationRequestPreviewSchema.parse(result.requestPreview));
    } catch (failure) { onError(failure instanceof Error ? failure.message : "No se pudieron preparar las referencias."); }
    finally { setLoading(false); }
  }
  const role = { face: "Rostro original del preset", body: "Cuerpo del preset", garment: "Ropa separada de Shopify", canvas: "Composición que se ajusta", art: "Dirección de arte" };
  return <section className="generation-diagnostics"><button type="button" disabled={disabled || loading} onClick={() => void inspect()}>{loading ? "Preparando fuentes…" : "Ver referencias preparadas · sin generar"}</button><p>Esta consulta muestra las entradas. No crea una imagen ni certifica la fidelidad del resultado.</p>{displayed && <div className="garment-source-grid">{displayed.body.reference_images.map((image, index) => { const audit = displayed.referencePreparation?.entries.find(entry => entry.reference === index + 1); return <figure key={index}><ImageZoom src={image.image} alt={audit ? role[audit.role] : "Referencia histórica"} /><figcaption>{audit ? role[audit.role] : "Referencia de una tarea anterior"}</figcaption></figure>; })}</div>}</section>;
}
