import { NextResponse } from "next/server";
import { z } from "zod";
import { listNativeCharacters, trainPresetCharacter, generateNativeIdentity } from "@/lib/magnific/characters";

const inputSchema = z.discriminatedUnion("action", [z.object({ action: z.literal("train"), presetId: z.string().min(1).max(100), requestId: z.string().uuid(), modelAssets: z.record(z.string(), z.string().max(16_000_100)).optional() }), z.object({ action: z.literal("identity"), presetId: z.string().min(1).max(100), characterId: z.string().min(1).max(100), requestId: z.string().uuid() })]);
const submissions = new Map<string, { signature: string; expires: number; task: Promise<unknown> }>();
export async function GET() {
  try { return NextResponse.json({ characters: await listNativeCharacters() }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return NextResponse.json({ error: "No se pudieron consultar los personajes. Verificá la conexión de Magnific." }, { status: 502 }); }
}
export async function POST(request: Request) {
  try {
    const input = inputSchema.parse(await request.json());
    const signature = JSON.stringify(input);
    for (const [key, entry] of submissions) if (entry.expires <= Date.now()) submissions.delete(key);
    const previous = submissions.get(input.requestId);
    if (previous) return previous.signature === signature ? NextResponse.json(await previous.task) : NextResponse.json({ error: "Este identificador pertenece a otra solicitud." }, { status: 409 });
    if (submissions.size >= 100) return NextResponse.json({ error: "Hay demasiadas solicitudes recientes." }, { status: 429 });
    const task = input.action === "train" ? trainPresetCharacter(input.presetId, new URL(request.url).origin, input.modelAssets) : generateNativeIdentity(input.presetId, input.characterId);
    submissions.set(input.requestId, { signature, task, expires: Date.now() + 24 * 3600_000 });
    return NextResponse.json(await task);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message.replace(/MAGNIFIC_\d+:/g, "") : "No se pudo iniciar la tarea. No se reintentó automáticamente." }, { status: error instanceof z.ZodError ? 400 : 502 });
  }
}
