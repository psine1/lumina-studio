import { z } from "zod";
import catalog from "./model-catalog.json";
import { nativeIdentitySchema, type NativeIdentity } from "./schema";
import { loadSessionData, saveSessionEntries } from "./storage";

export const MODEL_LIBRARY_CHANGED = "lumina:model-library-changed";
export const nativeProfileSchema = z.object({
  presetId: z.string().optional(),
  sourceFingerprint: z.string().max(200).optional(),
  pendingRequest: z.object({ action: z.enum(["train", "identity"]), requestId: z.string().uuid() }).optional(),
  trainingTaskId: z.string().optional(),
  character: z.object({ id: z.string(), name: z.string(), training: z.object({ status: z.string() }) }).nullable().optional(),
  identityTaskId: z.string().optional(),
  identityStatus: z.enum(["pending", "completed", "failed"]).optional(),
  image: nativeIdentitySchema.shape.image.optional(),
  characterId: z.string().optional(),
  approvedIdentity: nativeIdentitySchema.extend({ sourceFingerprint: z.string(), validatedAt: z.string().datetime() }).optional(),
});
export type NativeProfile = z.infer<typeof nativeProfileSchema>;

/** A completed provider character confirms training, not an unacknowledged image-generation request. */
export function reconcileNativeTraining(presetId: string, profile: NativeProfile, characters: NonNullable<NativeProfile["character"]>[]): NativeProfile {
  if (profile.presetId && profile.presetId !== presetId) throw new Error("La ficha pertenece a otro personaje.");
  const character = characters.find(character => character.name === `lumina_${presetId}`) || null;
  return { ...profile, character, ...(profile.pendingRequest?.action === "train" && character?.training.status.toLowerCase() === "completed" ? { pendingRequest: undefined } : {}) };
}

export const identityStatusLabels = {
  untrained: "Sin entrenar", training: "Entrenamiento en curso", trained: "Listo para probar",
  testing: "Prueba en curso", review: "Prueba por validar", validated: "Identidad validada",
  "needs-review": "Revisar originales nuevos", failed: "Revisar tarea fallida", uncertain: "Consultar solicitud pendiente",
  unavailable: "Estado no disponible",
} as const;
export type IdentityStatus = keyof typeof identityStatusLabels;
export type IdentitySummary = { presetId: string; status: IdentityStatus; validatedAt?: string };
const summarySchema = z.object({ presetId: z.string(), status: z.enum(Object.keys(identityStatusLabels) as [IdentityStatus, ...IdentityStatus[]]), sourceFingerprint: z.string(), validatedAt: z.string().optional() });

export function modelSourceFingerprint(presetId: string): string {
  const person = catalog.find(person => person.id === presetId);
  if (!person) throw new Error("El personaje no pertenece a la biblioteca.");
  return `${person.assetHashes.face}:${person.assetHashes.body}`;
}

function scopedProfile(presetId: string, value: unknown): NativeProfile {
  const parsed = nativeProfileSchema.parse(value);
  if (parsed.presetId && parsed.presetId !== presetId || parsed.approvedIdentity && parsed.approvedIdentity.presetId !== presetId) throw new Error("La identidad guardada pertenece a otro personaje.");
  // Earlier versions stored a downloaded proof without an explicit completion status.
  return { ...parsed, presetId, identityStatus: parsed.identityStatus ?? (parsed.image ? "completed" : undefined) };
}

export function validatedIdentity(presetId: string, profile: NativeProfile): NativeIdentity | null {
  const approved = profile.approvedIdentity;
  return approved?.presetId === presetId && approved.sourceFingerprint === modelSourceFingerprint(presetId) ? approved : null;
}

export function nativeProfileStatus(presetId: string, profile: NativeProfile): IdentityStatus {
  if (profile.approvedIdentity) return validatedIdentity(presetId, profile) ? "validated" : "needs-review";
  if (profile.sourceFingerprint && profile.sourceFingerprint !== modelSourceFingerprint(presetId)) return "needs-review";
  if (profile.identityStatus === "failed") return "failed";
  if (profile.image && profile.characterId) return "review";
  if (profile.identityTaskId) return "testing";
  const trainingStatus = profile.character?.training.status.toLowerCase();
  if (trainingStatus === "failed" || trainingStatus === "error") return "failed";
  if (trainingStatus === "completed") return "trained";
  if (profile.character || profile.trainingTaskId) return "training";
  if (profile.pendingRequest) return "uncertain";
  return "untrained";
}

export async function loadNativeProfile(presetId: string): Promise<NativeProfile> {
  modelSourceFingerprint(presetId);
  const stored = await loadSessionData(`native-${presetId}`);
  return stored ? scopedProfile(presetId, stored) : { presetId };
}

export async function saveNativeProfile(presetId: string, value: NativeProfile): Promise<NativeProfile> {
  const profile = scopedProfile(presetId, value);
  const summary = { presetId, status: nativeProfileStatus(presetId, profile), sourceFingerprint: modelSourceFingerprint(presetId), validatedAt: profile.approvedIdentity?.validatedAt };
  await saveSessionEntries([[`native-${presetId}`, profile], [`native-summary-${presetId}`, summary]]);
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(MODEL_LIBRARY_CHANGED));
  return profile;
}

/** Approval is explicit and local to a person; it never approves any Shopify garment. */
export async function approveNativeIdentity(presetId: string, value: NativeProfile): Promise<NativeProfile> {
  const profile = scopedProfile(presetId, value), fingerprint = modelSourceFingerprint(presetId);
  if (!profile.image || !profile.characterId || profile.identityStatus !== "completed") throw new Error("Primero recuperá y revisá una prueba de identidad terminada.");
  if (profile.sourceFingerprint && profile.sourceFingerprint !== fingerprint) throw new Error("Los originales cambiaron desde esta prueba. Prepará otra prueba antes de validar.");
  if (profile.character && (profile.character.id !== profile.characterId || profile.character.name !== `lumina_${presetId}`)) throw new Error("La prueba no corresponde al personaje seleccionado.");
  const approvedIdentity = { presetId, characterId: profile.characterId, image: profile.image, sourceFingerprint: fingerprint, validatedAt: new Date().toISOString() };
  return saveNativeProfile(presetId, { ...profile, approvedIdentity });
}

export async function loadIdentitySummaries(): Promise<Record<string, IdentitySummary>> {
  const entries = await Promise.all(catalog.map(async person => {
    try {
      const stored = await loadSessionData(`native-summary-${person.id}`);
      if (stored) {
        const summary = summarySchema.parse(stored);
        if (summary.presetId !== person.id) throw new Error("Resumen de otro personaje.");
        return [person.id, { ...summary, status: summary.sourceFingerprint !== modelSourceFingerprint(person.id) ? "needs-review" : summary.status }] as const;
      }
      const legacy = await loadNativeProfile(person.id);
      if (Object.keys(legacy).length > 1) await saveNativeProfile(person.id, legacy);
      return [person.id, { presetId: person.id, status: nativeProfileStatus(person.id, legacy) }] as const;
    } catch {
      return [person.id, { presetId: person.id, status: "unavailable" as const }] as const;
    }
  }));
  return Object.fromEntries(entries);
}
