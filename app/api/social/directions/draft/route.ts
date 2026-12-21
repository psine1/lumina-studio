import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { z as z4 } from "zod/v4";

/** Turns a free description and up to 4 reference images into the six fields of an art direction. */
const inputSchema = z.object({
  name: z.string().trim().max(80).default(""),
  description: z.string().trim().max(1500).default(""),
  images: z.array(z.string().regex(/^data:image\/(png|jpeg|webp);base64,/).max(1_400_000)).max(4).default([]),
}).refine(value => value.description.length >= 10 || value.images.length > 0, "Escribí una descripción o subí al menos una imagen.");

const recipeSchema = z4.object({
  name: z4.string().describe("A short evocative name for the direction, in Spanish, 2-4 words."),
  scene: z4.string().describe("Location and set. Up to 3 alternatives separated by ' | '. Max 280 characters."),
  lighting: z4.string().describe("Light quality, direction, time of day, weather. One option. Max 190 characters."),
  pose: z4.string().describe("Pose, expression and attitude. Up to 3 alternatives separated by ' | '. Max 170 characters."),
  camera: z4.string().describe("Shot size, angle, lens feel and composition. Up to 3 alternatives separated by ' | '. Max 150 characters."),
  palette: z4.string().describe("Colours of the environment only, never the garment. Max 110 characters."),
  details: z4.string().describe("Props, texture, film grain, styling details. Max 260 characters."),
});

const SYSTEM = `You are the art director of a high-fashion campaign studio. You turn a brand's mood references and notes into an art-direction recipe that an image model follows to shoot a real garment on a real model.

Write every field in Spanish, as concrete visual instructions an image model can follow: places, materials, light sources, camera choices. Describe what to photograph, not feelings. Never describe the garment, the model's identity, faces, logos or text in the image: those come from other references. Leave the environment palette free of the garment colour. When the references disagree, follow the written notes. Keep each field within its limit.`;

const LIMITS = { scene: 300, lighting: 200, pose: 180, camera: 160, palette: 120, details: 280 } as const;

export async function POST(request: Request) {
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Revisá los datos." }, { status: 400 });
  const { name, description, images } = parsed.data;
  try {
    // Uses ANTHROPIC_API_KEY from the environment. The base URL is fixed so a local tool's proxy setting is never picked up.
    const client = new Anthropic({ baseURL: process.env.LUMINA_ANTHROPIC_BASE_URL || "https://api.anthropic.com" });
    const content: Anthropic.Beta.BetaContentBlockParam[] = [
      ...images.map((image, index): Anthropic.Beta.BetaContentBlockParam[] => {
        const [header, data] = image.split(",", 2), mediaType = header.slice(5, header.indexOf(";")) as "image/png" | "image/jpeg" | "image/webp";
        return [{ type: "text", text: `Reference ${index + 1}:` }, { type: "image", source: { type: "base64", media_type: mediaType, data } }];
      }).flat(),
      { type: "text", text: `${name ? `Working name: ${name}\n` : ""}Notes from the brand:\n${description || "(no notes: read the references)"}\n\nWrite the recipe.` },
    ];
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(recipeSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return NextResponse.json({ error: "No se pudo convertir esta descripción. Probá con otras palabras o completá los campos a mano." }, { status: 422 });
    const out = response.parsed_output;
    const recipe = Object.fromEntries(Object.entries(LIMITS).map(([key, max]) => [key, String(out[key as keyof typeof LIMITS] ?? "").replace(/\s+/g, " ").trim().slice(0, max)]));
    return NextResponse.json({ name: (name || out.name).trim().slice(0, 80), recipe }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || (error instanceof Error && /api key|apiKey|authentication|credentials/i.test(error.message) && !(error instanceof Anthropic.APIError))) {
      return NextResponse.json({ error: "El asistente de texto no está configurado. Completá los campos a mano.", unavailable: true }, { status: 503 });
    }
    if (error instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "El asistente está ocupado. Probá en un minuto." }, { status: 429 });
    if (error instanceof Anthropic.APIError) return NextResponse.json({ error: "El asistente no respondió. Completá los campos a mano o probá de nuevo." }, { status: 502 });
    return NextResponse.json({ error: "No se pudo convertir la descripción." }, { status: 500 });
  }
}
