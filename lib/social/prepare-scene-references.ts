import type { FaceDetector, ImageSegmenter } from "@mediapipe/tasks-vision";
import { mediaUrl } from "./composition";
import { mergeFaceBoxes, redactFacePixels, type FaceBox } from "./face-isolation";
import { collectSceneReferences, garmentPixels, SceneReferenceError, type ReferencePreparationPolicy } from "./scene-references";

let modelsPromise: Promise<{ face: FaceDetector; clothes: ImageSegmenter }> | undefined;
let queue: Promise<void> = Promise.resolve();
const BASE = "/vision";
async function models() {
  if (!modelsPromise) modelsPromise = (async () => {
    const { FilesetResolver, FaceDetector, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
    const face = await FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: `${BASE}/face-detector.tflite`, delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: .6 });
    try {
      const clothes = await ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: `${BASE}/garment-segmenter.tflite`, delegate: "CPU" }, runningMode: "IMAGE", outputCategoryMask: true, outputConfidenceMasks: false });
      const labels = clothes.getLabels().map(label => label.toLowerCase().replace(/[^a-z]/g, ""));
      if (labels.indexOf("clothes") < 0 || labels.indexOf("faceskin") < 0 || labels.indexOf("bodyskin") < 0) { clothes.close(); throw new Error("Unexpected clothing categories"); }
      return { face, clothes };
    } catch (error) { face.close(); throw error; }
  })().catch(error => { modelsPromise = undefined; throw error; });
  return modelsPromise;
}
async function canvasImage(source: string, assets: Record<string, string>) {
  const image = new Image(); let objectUrl: string | undefined;
  try {
    if (assets[source] || source.startsWith("data:")) image.src = assets[source] || source;
    else { const response = await fetch(mediaUrl(source), { cache: "no-store" }); if (!response.ok) throw new Error("Reference unavailable"); objectUrl = URL.createObjectURL(await response.blob()); image.src = objectUrl; }
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 24_000_000) throw new Error("Reference size");
    const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true }); if (!context) throw new Error("Canvas unavailable"); context.drawImage(image, 0, 0); return canvas;
  } finally { if (objectUrl) URL.revokeObjectURL(objectUrl); }
}
function detectFaces(model: FaceDetector, source: HTMLCanvasElement): FaceBox[] {
  const boxes: FaceBox[] = [];
  const collect = (image: HTMLCanvasElement, left: number, top: number) => {
    for (const detection of model.detect(image).detections) {
      const box = detection.boundingBox; if (!box) continue;
      const x = Math.max(0, (left + box.originX) / source.width), y = Math.max(0, (top + box.originY) / source.height);
      const right = Math.min(1, (left + box.originX + box.width) / source.width), bottom = Math.min(1, (top + box.originY + box.height) / source.height);
      if (right > x && bottom > y) boxes.push({ x, y, width: right - x, height: bottom - y });
    }
  };
  collect(source, 0, 0);
  const tile = document.createElement("canvas"), context = tile.getContext("2d"); if (!context) throw new Error("Canvas unavailable");
  try {
    for (const divisor of [2, 3]) {
      tile.width = Math.ceil(source.width / divisor); tile.height = Math.ceil(source.height / divisor);
      const positions = Array.from({ length: divisor * 2 - 1 }, (_, index) => index / (divisor * 2 - 2));
      for (const row of positions) for (const column of positions) {
        const left = Math.round((source.width - tile.width) * column), top = Math.round((source.height - tile.height) * row);
        context.clearRect(0, 0, tile.width, tile.height); context.drawImage(source, left, top, tile.width, tile.height, 0, 0, tile.width, tile.height); collect(tile, left, top);
      }
    }
  } finally { tile.width = tile.height = 0; }
  return mergeFaceBoxes(boxes);
}
function isolateClothes(model: ImageSegmenter, frame: HTMLCanvasElement, faces: FaceBox[]) {
  const labels = model.getLabels().map(label => label.toLowerCase().replace(/[^a-z]/g, "")), clothes = labels.indexOf("clothes");
  const result = model.segment(frame);
  try {
    const mask = result.categoryMask; if (!mask) throw new SceneReferenceError("No se pudo separar la ropa de la foto de Shopify.");
    const categories = mask.getAsUint8Array(), context = frame.getContext("2d", { willReadFrequently: true })!;
    const original = context.getImageData(0, 0, frame.width, frame.height);
    const isolated = garmentPixels(original.data, frame.width, frame.height, categories, mask.width, mask.height, [clothes], faces);
    const skinClasses = [labels.indexOf("faceskin"), labels.indexOf("bodyskin"), labels.indexOf("hair")];
    let humanPixels = 0; for (const category of categories) if (skinClasses.includes(category)) humanPixels++;
    if (isolated.coverage < .002) {
      if (faces.length || humanPixels / categories.length > .005) throw new SceneReferenceError("No se pudo separar la prenda con suficiente detalle. Elegí otra foto principal de Shopify, preferentemente de producto.");
      // A product-only photograph already has no detected wearer. Freeze its full-color pixels.
      return { mode: "product-only" as const, coverage: 1 };
    }
    original.data.set(isolated.pixels); context.putImageData(original, 0, 0);
    return { mode: "segmented" as const, coverage: isolated.coverage };
  } finally { result.close(); }
}

/** One local preparation and one paid generation; no proof, review gate or repair task. */
export function prepareSceneReferences(sources: string[], policy: ReferencePreparationPolicy, assets: Record<string, string>) {
  const task = queue.then(async () => {
    const { face, clothes } = await models();
    return collectSceneReferences(sources, policy, {
      load: source => canvasImage(source, assets), faces: frame => detectFaces(face, frame),
      hideFaces: (frame, boxes) => { const context = frame.getContext("2d", { willReadFrequently: true })!, pixels = context.getImageData(0, 0, frame.width, frame.height); pixels.data.set(redactFacePixels(pixels.data, frame.width, frame.height, boxes)); context.putImageData(pixels, 0, 0); },
      isolateGarment: (frame, boxes) => isolateClothes(clothes, frame, boxes), encode: frame => frame.toDataURL("image/png"),
      release: frame => { frame.width = frame.height = 0; }, yieldControl: () => new Promise<void>(resolve => setTimeout(resolve, 0)),
    });
  }).catch(error => { throw error instanceof SceneReferenceError ? error : new SceneReferenceError("No se pudieron preparar los originales y la ropa. Comprobá que estén disponibles los archivos de visión de la app; no se inició una generación."); });
  queue = task.then(() => {}, () => {}); return task;
}
