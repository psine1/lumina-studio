import type { FaceIsolationAudit } from "@/lib/social/face-isolation";
import type { SceneReferenceAudit } from "@/lib/social/scene-references";
export type StudioMode = "image" | "edit" | "video" | "history";

export type GenerationStatus = "pending" | "processing" | "completed" | "failed";

export type GenerationRecord = {
  id: string;
  taskId?: string;
  type: Exclude<StudioMode, "history">;
  provider: string;
  model: string;
  modelLabel: string;
  prompt: string;
  status: GenerationStatus;
  createdAt: string;
  resultUrl?: string;
  aspectRatio?: string;
  summary: string[];
  error?: string;
};

export type ModelCapabilities = {
  textToImage?: boolean;
  imageToImage?: boolean;
  editing?: boolean;
  textToVideo?: boolean;
  imageToVideo?: boolean;
  references?: boolean;
  maxReferences?: number;
  startImage?: boolean;
  endImage?: boolean;
  audio?: boolean;
  seed?: boolean;
  duration?: boolean;
  resolution?: boolean;
  aspectRatio?: boolean;
  quantity?: boolean;
  promptEnhancement?: boolean;
};

export type AppModel = {
  id: string;
  label: string;
  type: "image" | "video" | "both";
  modes: Array<Exclude<StudioMode, "history">>;
  provider: string;
  description: string;
  endpoint: string;
  statusEndpoint: string;
  capabilities: ModelCapabilities;
  supportedAspectRatios?: string[];
  supportedDurations?: string[];
  supportedResolutions?: string[];
  badges: string[];
  metadata?: Record<string, unknown>;
};

export type MagnificTask = {
  requestPreview?: PreparedGenerationRequest;
  data?: { task_id?: string; status?: string; generated?: string[]; error?: string; message?: string };
  message?: string;
  error?: string;
};

export type PreparedGenerationRequest = { referencePreparation?: SceneReferenceAudit; faceIsolation?: FaceIsolationAudit; purpose?: "preset-scene-v1" | "preset-scene-edit-v1" | "background-only" | "performance-proof" | "garment-correction" | "fitting-source-edit" | "campaign-scene" | "campaign-scene-edit"; endpoint: string; body: { prompt: string; aspect_ratio: string; resolution: string; reference_images: { image: string; text: string; mime_type?: string }[]; use_google_search_tool?: boolean } };
