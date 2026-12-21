import { NextResponse } from "next/server";
import { z } from "zod";
import { ModelAssetError } from "@/lib/social/model-assets";
import { SceneReferenceError, validateSceneReferences } from "@/lib/social/scene-references";
import { referenceSourceHash } from "@/lib/social/face-isolation";
import { generateImage, previewImageRequest, MagnificRequestError } from "@/lib/magnific/client";
import { getProduct, ShopifyError } from "@/lib/shopify/client";
import { regenerationSettings, referencePlan, socialAspectRatio, socialGenerationSchema } from "@/lib/social/generation";
import { scenePrompt } from "@/lib/social/scene-generation";
import type { PreparedGenerationRequest } from "@/types/generation";

type Result = { requestPreview?: PreparedGenerationRequest; taskId: string; stage: "campaign"; model: "nano-banana-pro"; productReferenceCount: number; totalProductImages: number };
const submissions = new Map<string, { signature: string; expires: number; task: Promise<Result> }>();
/** One click creates one integrated image. Existing tasks are queried through GET, never retried here. */
export async function POST(request: Request) {
  try {
    const input = socialGenerationSchema.parse(await request.json());
    if (input.performanceProof || input.garmentCorrection) return NextResponse.json({ error: "Las pruebas y aprobaciones previas fueron retiradas. Actualizá la app para crear la escena directamente o ajustar la imagen actual." }, { status: 400 });
    input.generationSettings = regenerationSettings(input.generationSettings);
    const signature = await referenceSourceHash(JSON.stringify(input));
    for (const [key, entry] of submissions) if (entry.expires < Date.now()) submissions.delete(key);
    const existing = !input.previewOnly && submissions.get(input.requestId);
    if (existing) {
      if (existing.signature !== signature) return NextResponse.json({ error: "La solicitud ya se usó con otras referencias. No se inició otra generación." }, { status: 409 });
      return NextResponse.json(await existing.task, { headers: { "Cache-Control": "no-store" } });
    }
    const task = (async (): Promise<Result> => {
      const product = await getProduct(input.productId);
      if (!product.images.nodes.some(image => image.url === input.imageUrl)) throw new ShopifyError("La foto principal ya no pertenece a este producto. Actualizá Shopify antes de generar.", 400);
      const selected = input.generationSettings.garmentReferences;
      if (selected && selected.productId !== product.id) throw new ShopifyError("Las fotos seleccionadas corresponden a otra prenda.", 400);
      const plan = referencePlan(product, input.imageUrl, input.generationSettings, input.editSource);
      if (input.expectedModel && input.expectedModel !== plan.model) throw new ShopifyError("Las referencias requieren Nano Banana Pro. Actualizá la app antes de generar.", 409);
      const preparedReferences = await validateSceneReferences(plan.referenceImages, plan.preparationPolicy, input.preparedReferences);
      const generationInput = { preparedReferences, modelAssets: input.modelAssets, assetBaseUrl: new URL(request.url).origin, model: plan.model, referenceImages: plan.referenceImages, referenceLabels: plan.referenceLabels, prompt: scenePrompt(input.generationSettings, plan, { title: product.title, brief: input.brief, refinement: input.refinement, edit: input.editSource, brand: input.brand, layout: input.layout, variation: input.variation }), aspectRatio: socialAspectRatio(input.format), resolution: "2K" };
      const base = { stage: "campaign" as const, model: plan.model, productReferenceCount: plan.productImages.length, totalProductImages: plan.totalProductImages };
      const purpose = input.editSource ? "preset-scene-edit-v1" as const : "preset-scene-v1" as const;
      if (input.previewOnly) return { ...base, taskId: "", requestPreview: { ...await previewImageRequest(generationInput), purpose } };
      const result = await generateImage(generationInput);
      return { ...base, taskId: z.string().min(1).parse(result.data?.task_id), requestPreview: result.requestPreview ? { ...result.requestPreview, purpose } : undefined };
    })();
    if (!input.previewOnly) submissions.set(input.requestId, { signature, task, expires: Date.now() + 60 * 60_000 });
    return NextResponse.json(await task, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SceneReferenceError || error instanceof ModelAssetError) return NextResponse.json({ error: error.message, stage: "reference-preparation" }, { status: 400 });
    if (error instanceof MagnificRequestError) return NextResponse.json({ error: error.message, stage: "request-validation" }, { status: 400 });
    if (error instanceof ShopifyError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: "Revisá la foto de la prenda, el preset y la dirección de arte." }, { status: 400 });
    const message = error instanceof Error ? error.message : "Unknown provider error";
    console.error("Social Magnific generation failed:", message.slice(0, 700));
    if (message === "MAGNIFIC_API_KEY_MISSING") return NextResponse.json({ error: "Falta MAGNIFIC_API_KEY en el servidor." }, { status: 503 });
    if (/^MAGNIFIC_(401|403):/.test(message)) return NextResponse.json({ error: "Magnific rechazó el acceso. Revisá la clave y los permisos de la cuenta." }, { status: 502 });
    if (message.startsWith("MAGNIFIC_400:")) return NextResponse.json({ error: "Magnific rechazó los parámetros: " + message.slice(13, 700) }, { status: 400 });
    return NextResponse.json({ error: "No se pudo iniciar la escena con Magnific. No se reintentó automáticamente; consultá las tareas del proveedor antes de generar otra vez." }, { status: 502 });
  }
}
