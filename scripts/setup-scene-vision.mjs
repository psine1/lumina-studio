import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile, copyFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const root = resolve(import.meta.dirname, ".."), output = join(root, "public/vision");
const models = [
  ["face-detector.tflite", "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite"],
  ["garment-segmenter.tflite", "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite"],
];
await mkdir(join(output, "wasm"), { recursive: true });
const manifest = { package: "@mediapipe/tasks-vision@0.10.32", files: [] };
for (const [name, source] of models) {
  const response = await fetch(source); if (!response.ok) throw new Error(`Model download failed: ${name} (${response.status})`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length < 100_000 || data.length > 20_000_000 || data.subarray(4, 8).toString() !== "TFL3") throw new Error(`Invalid model: ${name}`);
  await writeFile(join(output, name), data); manifest.files.push({ name, source, bytes: data.length, sha256: createHash("sha256").update(data).digest("hex") });
}
const wasmDirectory = join(root, "node_modules/@mediapipe/tasks-vision/wasm");
for (const name of await readdir(wasmDirectory)) {
  if (!/\.(?:wasm|js)$/.test(name)) continue;
  const data = await readFile(join(wasmDirectory, name)); await copyFile(join(wasmDirectory, name), join(output, "wasm", name));
  manifest.files.push({ name: `wasm/${name}`, bytes: data.length, sha256: createHash("sha256").update(data).digest("hex") });
}
await copyFile(join(root, "node_modules/@mediapipe/tasks-vision/README.md"), join(output, "MEDIAPIPE.md"));
await writeFile(join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Prepared ${manifest.files.length} local vision files. No photos uploaded; no generation calls.`);
