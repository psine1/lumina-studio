import { z } from "zod";
import { NextResponse } from "next/server";
import { getGenerationStatus, normalizeAsset, normalizeGenerationStatus } from "@/lib/magnific/client";
import { downloadProviderResult, ResultDownloadError } from "@/lib/magnific/result-download";
import { SOCIAL_IMAGE_MODEL } from "@/lib/social/generation";
import { socialModelSchema } from "@/lib/social/schema";
import { providerFailureReason } from "@/lib/social/generation-errors";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  let taskId = "", modelId = "";
  try {
    const { id } = await context.params; taskId = id;
    if (!/^[a-zA-Z0-9_-]{1,150}$/.test(id)) return NextResponse.json({ error: "Tarea inválida." }, { status: 400 });
    const query = new URL(request.url).searchParams;
    const model = z.union([socialModelSchema, z.literal("mystic")]).safeParse(query.get("model") || SOCIAL_IMAGE_MODEL);
    if (!model.success) return NextResponse.json({ error: "Modelo no válido." }, { status: 400 });
    modelId = model.data;
    const assetRequest = query.get("asset") === "1";
    const task = await getGenerationStatus(model.data, id, { fresh: assetRequest });
    const status = normalizeGenerationStatus(task.data?.status), asset = task.data?.generated?.[0];
    const failureReason = status === "failed" ? providerFailureReason(task) : undefined;
    if (!assetRequest) return NextResponse.json({ status, hasImage: Boolean(asset), failureReason, taskId: id }, { headers: { "Cache-Control": "no-store" } });
    if (status !== "completed" || !asset) return NextResponse.json({ error: "El archivo todavía no está disponible. Se consultará esta misma tarea.", code: "RESULT_NOT_READY", retryable: status !== "failed", taskId: id }, { status: 409, headers: { "Cache-Control": "no-store" } });
    const result = await downloadProviderResult(normalizeAsset(asset, "image"));
    return new Response(result.bytes, { headers: { "Content-Type": result.contentType, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    const known = error instanceof ResultDownloadError;
    const code = known ? error.code : "RESULT_QUERY_FAILED";
    // Never log the signed image URL, token, image body or API key.
    console.error("Social result recovery failed", { taskId, model: modelId, code, ...(known && error.upstreamStatus ? { upstreamStatus: error.upstreamStatus } : {}) });
    return NextResponse.json({ error: known ? error.message : "No se pudo consultar el resultado de Magnific. Conservamos la tarea para recuperarla sin generar otra imagen.", code, retryable: known ? error.retryable : true, stage: known ? "result-download" : "result-query", taskId, ...(known && code === "RESULT_HTTP" && error.upstreamStatus === 403 && error.assetUrl ? { directAssetUrl: error.assetUrl } : {}) }, { status: code === "RESULT_TOO_LARGE" ? 413 : 502, headers: { "Cache-Control": "no-store" } });
  }
}
