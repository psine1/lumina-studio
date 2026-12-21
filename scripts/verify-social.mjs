import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import ts from "typescript";

// Run the real TypeScript services with Node's test facilities, without another dependency.
const moduleCache = new Map();
async function moduleUrl(path) {
  if (moduleCache.has(path.href)) return moduleCache.get(path.href);
  if (path.pathname.endsWith(".json")) return `data:text/javascript;base64,${Buffer.from(`export default ${await readFile(path, "utf8")}`).toString("base64")}`;
  let code = ts.transpileModule(await readFile(path, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  const imports = [...code.matchAll(/from\s+["']([^"']+)["']/g)];
  for (const match of imports) {
    const specifier = match[1];
    const resolved = specifier.startsWith("@/") ? await moduleUrl(new URL(`../${specifier.slice(2)}${specifier.endsWith(".json") ? "" : ".ts"}`, import.meta.url)) : specifier.startsWith(".") ? await moduleUrl(new URL(specifier.endsWith(".json") ? specifier : `${specifier}.ts`, path)) : import.meta.resolve(specifier === "next/server" ? "next/server.js" : specifier);
    code = code.replace(match[0], `from ${JSON.stringify(resolved)}`);
  }
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  moduleCache.set(path.href, url);
  return url;
}
const schema = await import(await moduleUrl(new URL("../lib/social/schema.ts", import.meta.url)));
const { EditHistory, sameComposition } = await import(await moduleUrl(new URL("../lib/social/history.ts", import.meta.url)));
const { copyDesign, applyDesignToPieces, undoAppliedDesign } = await import(await moduleUrl(new URL("../lib/social/design.ts", import.meta.url)));
const { snapLayer } = await import(await moduleUrl(new URL("../lib/social/snapping.ts", import.meta.url)));
const { foregroundConfidence, confidenceAlpha, refineMaskAlpha } = await import(await moduleUrl(new URL("../lib/social/mask.ts", import.meta.url)));
const foreground = foregroundConfidence([new Float32Array([1, .75, 0]), new Float32Array([0, .25, 1])], ["background", "person"]);
assert.deepEqual(Array.from(foreground), [0, .25, 1], "Multiclass segmentation inverts background confidence, never masks out the person");
assert.deepEqual(Array.from(foregroundConfidence([new Float32Array([0, .5, 1])], ["person"])), [0, .5, 1], "Single foreground maps stay uninverted");
assert.throws(() => foregroundConfidence([new Float32Array([0]), new Float32Array([1])], []));
assert.deepEqual(Array.from(confidenceAlpha(new Float32Array([0, .1, .45, .8, 1]))), [0, 0, 127, 255, 255]);
const alphaSample = new Uint8ClampedArray(49); alphaSample[24] = 255;
const grown = refineMaskAlpha(alphaSample, 7, 7, 1, 0);
assert.equal(Array.from(grown).filter(Boolean).length, 9, "Expanding preserves a square neighborhood");
assert.deepEqual(refineMaskAlpha(grown, 7, 7, -1, 0), alphaSample, "Contracting removes the surrounding edge");
const feathered = refineMaskAlpha(alphaSample, 7, 7, 0, 1);
assert(feathered[24] > 0 && feathered[24] < 255); assert(feathered[23] > 0); assert.equal(alphaSample[23], 0, "Refinement never mutates the original mask");
assert.deepEqual(refineMaskAlpha(alphaSample, 7, 7, 0, 0), alphaSample);
const editHistory = new EditHistory(0, Object.is, 3);
editHistory.begin(); editHistory.commit(1); editHistory.commit(2); editHistory.commit(3); editHistory.end();
assert.equal(editHistory.undo(), 0, "A complete drag is one undo action");
assert.equal(editHistory.redo(), 3);
editHistory.commit(4, "field", 1000); editHistory.commit(5, "field", 1200);
assert.equal(editHistory.undo(), 3, "Continuous typing is grouped");
editHistory.commit(6); assert.equal(editHistory.canRedo, false, "A new edit invalidates redo");
editHistory.commit(7); editHistory.commit(8); editHistory.commit(9);
assert.equal(editHistory.undo(), 8); assert.equal(editHistory.undo(), 7); assert.equal(editHistory.undo(), 6); assert.equal(editHistory.undo(), null);
editHistory.reset(42); assert.equal(editHistory.canUndo, false); assert.equal(editHistory.canRedo, false);
const snapBox = { x: 0, y: 0, width: 100, height: 100 };
const snappedCenter = snapLayer(snapBox, 447, 451, 1000, 1000, [], 8);
assert.equal(snappedCenter.x, 450); assert.equal(snappedCenter.y, 450); assert.equal(snappedCenter.guideX, 500);
assert.equal(snapLayer(snapBox, 48, 130, 1000, 1000, [], 8).x, 50, "Canvas margins snap");
assert.equal(snapLayer(snapBox, 296, 130, 1000, 1000, [{ x: 300, y: 300, width: 100, height: 100 }], 8).x, 300, "Other layers are alignment targets");
assert.equal(snapLayer(snapBox, 221, 231, 1000, 1000, [], 8).guideX, null);
const { compositionLayers, compositionStack, layerComposition, patchCompositionLayer, reorderLayer } = await import(await moduleUrl(new URL("../lib/social/layers.ts", import.meta.url)));
const { scaleLayerFromCorner } = await import(await moduleUrl(new URL("../lib/social/resize.ts", import.meta.url)));
const { zoomViewport } = await import(await moduleUrl(new URL("../lib/social/viewport.ts", import.meta.url)));
const anchor = { x: 170, y: -90 }, panBefore = { x: 40, y: 25 }, scaleBefore = .5;
const zoomed = zoomViewport(scaleBefore, panBefore, 2, anchor);
for (const axis of ["x", "y"]) assert.equal((anchor[axis] - zoomed.pan[axis]) / zoomed.scale, (anchor[axis] - panBefore[axis]) / scaleBefore, "Zoom keeps the inspected point under the cursor");
assert.deepEqual(zoomViewport(zoomed.scale, zoomed.pan, scaleBefore, anchor).pan, panBefore);
assert.equal(zoomViewport(1, panBefore, 100).scale, 4);
assert.equal(zoomViewport(1, panBefore, .001).scale, .05);
const { SADAELS } = await import(await moduleUrl(new URL("../lib/social/brands.ts", import.meta.url)));
const { editorialPresets, compose } = await import(await moduleUrl(new URL("../lib/social/presets.ts", import.meta.url)));
const { getCatalog, getProduct } = await import(await moduleUrl(new URL("../lib/shopify/client.ts", import.meta.url)));
const product = {
  id: "gid://shopify/Product/1", title: "Test garment", description: "Original catalog description", productType: "Test", status: "ACTIVE", tags: [], vendor: "SADAELS", handle: "test",
  images: { nodes: [{ id: "1", url: "https://cdn.shopify.com/s/files/1/test.jpg", altText: null, width: 800, height: 1200 }], pageInfo: { hasNextPage: false } },
  collections: { nodes: [], pageInfo: { hasNextPage: false } }, variants: { nodes: [{ id: "1", title: "M", price: "100", selectedOptions: [] }], pageInfo: { hasNextPage: false } },
};
const concepts = editorialPresets(product, SADAELS, "", true);
assert.equal(concepts.length, 3);
assert.equal(new Set(concepts.map((c) => c.layout)).size, 3);
assert(concepts.every((c) => c.onImageText === null));
assert(editorialPresets(product, SADAELS, "My copy", false, true).every((c) => c.onImageText === "My copy"));
const composition = compose(concepts[0], product.images.nodes[0].url, SADAELS, "portrait");
assert.equal(composition.productImage, product.images.nodes[0].url);
assert.equal(composition.logoVisible, false);
assert.equal(schema.compositionSchema.safeParse({ ...composition, productImage: "http://127.0.0.1/private" }).success, false);
assert.equal(schema.compositionSchema.safeParse({ ...composition, backgroundImage: "https://tracker.example/pixel" }).success, false);
assert.equal(schema.brandSchema.safeParse({ ...SADAELS, logo: "data:image/svg+xml;base64,PHN2Zz4=" }).success, false);

// Fixed queries, cached/renewed server token, and cursor transport. No product mutation is possible.
process.env.SHOPIFY_STORE_DOMAIN = "test.myshopify.com";
process.env.SHOPIFY_CLIENT_ID = "test-client";
process.env.SHOPIFY_CLIENT_SECRET = "test-secret";
delete process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;
const requests = []; let tokens = 0, rejectNextToken = false;
globalThis.fetch = async (url, init) => {
  requests.push({ url, init });
  assert.equal(init.redirect, "manual", "Cloudflare supports manual redirects; never forward credentials to a redirect target");
  if (url.endsWith("/oauth/access_token")) { tokens++; return Response.json({ access_token: `test-token-${tokens}`, expires_in: 86400 }); }
  if (rejectNextToken) { rejectNextToken = false; return new Response("", { status: 401 }); }
  const body = JSON.parse(init.body);
  assert(body.query.startsWith("query "));
  assert(!/\bmutation\b/.test(body.query));
  assert(!init.body.includes("test-secret"));
  return Response.json({ data: { shop: { currencyCode: "ARS" }, products: { nodes: [product], pageInfo: { hasNextPage: true, endCursor: "cursor-1" } } } });
};
const result = await getCatalog({});
assert.equal(result.products.length, 1);
await getCatalog({ after: "cursor-1", search: 'Test" OR status:draft' });
assert.equal(tokens, 1);
assert.equal(JSON.parse(requests.at(-1).init.body).variables.after, "cursor-1");
rejectNextToken = true;
await getCatalog({});
assert.equal(tokens, 2);
globalThis.fetch = async () => Response.json({ errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }] });
await assert.rejects(getCatalog({}), (error) => error.status === 429);

// Exercise shared preview/export rendering: output dimensions, photograph containment and editable text.
const { renderComposition, downloadComposition, imagePlacement, subjectMaskKey, hasSubjectMask } = await import(await moduleUrl(new URL("../lib/social/composition.ts", import.meta.url)));
globalThis.Image = class {
  naturalWidth = 800; naturalHeight = 1200;
  set src(value) { this.url = value; queueMicrotask(() => this.onload()); }
};
const draws = []; let textCalls = 0;
const textDraws = [];
const context = { save() {}, restore() {}, fillRect() {}, drawImage(...args) { draws.push(args); }, fillText(...args) { textCalls++; textDraws.push(args); }, measureText(value) { return { width: value.length * 20 }; } };
const canvas = { width: 0, height: 0, getContext: () => context };
for (const format of Object.keys(schema.formats)) {
  await renderComposition(canvas, { ...composition, format, text: "Editable text" }, SADAELS);
  assert.equal(canvas.width, schema.formats[format].width);
  assert.equal(canvas.height, schema.formats[format].height);
  const draw = draws.at(-1);
  assert.equal(draw.length, 5, "Original photograph is fitted, never cropped or reconstructed");
  assert(Math.abs(draw[3] / draw[4] - 800 / 1200) < .0001);
}
assert(textCalls > 0);
let clicked = false, downloadName = "", mime;
globalThis.document = { createElement(tag) {
  if (tag === "canvas") return { ...canvas, toBlob(callback, type) { mime = type; callback(new Blob(["test"], { type })); } };
  return { set href(_) {}, set download(value) { downloadName = value; }, click() { clicked = true; } };
} };
await downloadComposition(composition, SADAELS, "Test asset", "png");
assert(clicked); assert.equal(downloadName, "Test-asset.png"); assert.equal(mime, "image/png");
await downloadComposition(composition, SADAELS, "Test asset", "jpeg");
assert.equal(downloadName, "Test-asset.jpg"); assert.equal(mime, "image/jpeg");
// Foreground masking restores the person after behind layers and before front layers.
const layered = schema.compositionSchema.parse({ ...composition, text: "Behind", logoVisible: true, subjectMask: "data:image/png;base64,dGVzdA==", textStyle: { behindSubject: true } });
layered.subjectMaskKey = subjectMaskKey(layered);
assert(hasSubjectMask(layered));
assert(!hasSubjectMask({ ...layered, format: "story" }));
assert(!hasSubjectMask({ ...layered, generatedImage: "data:image/png;base64,bmV3" }));
const layerEvents = [];
const makeContext = (offscreen = false) => ({ save() {}, restore() {}, fillRect() {}, measureText: () => ({ width: 80 }), fillText() { layerEvents.push("text"); }, drawImage(source) { layerEvents.push(offscreen ? "offscreen" : source.url?.startsWith("data:") ? "logo" : source.getContext ? "foreground" : "photo"); }, set globalCompositeOperation(value) { if (value === "destination-in") layerEvents.push("mask"); } });
const oldDocument = globalThis.document;
globalThis.document = { createElement: () => { const ctx = makeContext(true); return { width: 0, height: 0, getContext: () => ctx }; } };
const mainContext = makeContext();
await renderComposition({ width: 0, height: 0, getContext: () => mainContext }, layered, { ...SADAELS, logo: "data:image/png;base64,bG9nbw==" });
assert(layerEvents.indexOf("text") < layerEvents.indexOf("foreground"));
assert(layerEvents.indexOf("mask") < layerEvents.indexOf("foreground"));
assert(layerEvents.indexOf("foreground") < layerEvents.lastIndexOf("logo"));
globalThis.document = oldDocument;


console.log("Studio core: layers, undo, mask utilities, rendering and Shopify read-only transport passed.");
const sceneModule = await import(await moduleUrl(new URL("../lib/social/scene-generation.ts", import.meta.url)));
const generationModule = await import(await moduleUrl(new URL("../lib/social/generation.ts", import.meta.url)));
const { createCampaignPieces } = await import(await moduleUrl(new URL("../lib/social/campaign-pieces.ts", import.meta.url)));
const { projectGenerationRequest } = await import(await moduleUrl(new URL("../lib/social/project-request.ts", import.meta.url)));
const referenceModule = await import(await moduleUrl(new URL("../lib/social/scene-references.ts", import.meta.url)));
const workflowModule = await import(await moduleUrl(new URL("../lib/social/workflow.ts", import.meta.url)));
const { reviewGenerationAction } = await import(await moduleUrl(new URL("../lib/social/review-action.ts", import.meta.url)));
const { loadCatalogModel } = await import(await moduleUrl(new URL("../lib/social/model-catalog-loader.ts", import.meta.url)));
const { snapshotVersions, restorePreviousVersion, checkpointProject, startGenerationVersion, projectVersions, restoreVersion } = await import(await moduleUrl(new URL("../lib/social/incremental-edit.ts", import.meta.url)));
const { selectGarmentPhoto, updateProjectCasting } = await import(await moduleUrl(new URL("../lib/social/casting.ts", import.meta.url)));
const people = JSON.parse(await readFile(new URL("../lib/social/model-catalog.json", import.meta.url), "utf8"));
assert.equal(people.length, 13);
const pngFixture = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const sceneProduct = schema.productSchema.parse({ ...product, title: "Aixa Dress", productType: "Dress", images: { ...product.images, nodes: [...product.images.nodes, { ...product.images.nodes[0], id: "back", url: "https://cdn.shopify.com/s/files/1/test-back.jpg" }] } });
const mainImage = sceneProduct.images.nodes[0].url;
const masterDirection = "MASTER_DIRECTION_SENTINEL. Noche, flash directo, auto antiguo y gesto teatral. END_ART_DIRECTION";
const initialSettings = schema.generationSettingsSchema.parse({ creativeMode: "new-model" });
let maxPrompt = 0;
function sceneProject(settings, image = null, id = "piece") {
  const now = new Date().toISOString();
  return schema.projectSchema.parse({ id, product: sceneProduct, brand: SADAELS, concept: concepts[0], composition: { ...composition, generatedImage: image, aiReviewed: false }, generationSettings: settings, creativeBrief: masterDirection, createdAt: now, updatedAt: now });
}
function preparedFor(plan) {
  return { version: "preset-scene-v1", entries: plan.referenceImages.map((source, index) => {
    const role = plan.preparationPolicy.roles[index];
    return { index, sourceHash: createHash("sha256").update(source).digest("hex"), facesDetected: role === "face" || role === "body" || role === "garment" || role === "canvas" ? 1 : 0, facesRemaining: 0, ...(role === "face" ? {} : { image: pngFixture }), ...(role === "garment" ? { garmentMode: "segmented", coverage: .3 } : {}) };
  }) };
}
async function assetsFor(plan) {
  const entries = [];
  for (const source of plan.referenceImages.filter(source => source.startsWith("/model-presets/"))) entries.push([source, "data:image/png;base64," + (await readFile(new URL("../public" + source, import.meta.url))).toString("base64")]);
  return Object.fromEntries(entries);
}
const presetSettings = [];
for (const person of people) {
  const settings = await loadCatalogModel(initialSettings, person.id);
  presetSettings.push(settings);
  assert.equal(settings.modelPresetId, person.id); assert.equal(settings.targetModelImage, person.faceDetail);
  assert.equal(settings.approvedFitting, null); assert.equal(settings.approvedPerson, null); assert.equal(settings.nativeIdentity, null);
  const contaminated = { ...settings, targetModelImage: pngFixture, modelViews: [pngFixture], nativeIdentity: { presetId: person.id, characterId: "generated-character", image: pngFixture }, approvedFitting: { presetId: person.id, productId: sceneProduct.id, image: pngFixture } };
  const before = JSON.stringify(contaminated), plan = generationModule.referencePlan(sceneProduct, mainImage, contaminated);
  assert.equal(JSON.stringify(contaminated), before);
  assert.equal(plan.stage, "campaign"); assert.equal(plan.referenceImages[0], person.faceDetail);
  assert.deepEqual(plan.referenceImages.slice(1, 3), [person.training.find(asset => asset.path.endsWith("/training-body-0.png")).path, person.body]);
  assert.deepEqual(plan.productImages, [mainImage]); assert(!plan.referenceImages.includes(pngFixture));
  const prompt = sceneModule.scenePrompt(settings, plan, { title: sceneProduct.title, brief: masterDirection, brand: SADAELS });
  assert(prompt.includes(masterDirection)); assert(prompt.includes("sole facial authority")); assert(prompt.includes("physical body"));
  assert(!prompt.includes("APPROVED OUTFIT")); assert.equal(prompt.includes("neutral test stage."), true);
  const normal = sceneProject(settings);
  assert.equal(workflowModule.pieceWorkflow(normal).phase, "scene-needed");
  assert.equal(reviewGenerationAction(normal, "").disabled, false);
  const batchGuide = workflowModule.campaignWorkflow([normal, { ...normal, id: "second" }]);
  assert.equal(batchGuide.kind, "generate"); assert.deepEqual(batchGuide.generateIds, ["piece", "second"]);
  const ready = sceneProject(settings, pngFixture);
  assert.equal(workflowModule.campaignWorkflow([ready]).kind, "download");
  assert.equal(reviewGenerationAction(ready, "Cambiar pose, expresión y fondo").disabled, false);
  const editSource = { image: pngFixture, productId: sceneProduct.id, presetId: person.id, stage: "campaign" };
  const editPlan = generationModule.referencePlan(sceneProduct, mainImage, settings, editSource);
  assert.equal(editPlan.referenceImages[0], pngFixture); assert.equal(editPlan.referenceImages[1], person.faceDetail);
  const editPrompt = sceneModule.scenePrompt(settings, editPlan, { title: sceneProduct.title, brief: masterDirection, refinement: "Sonreír y mirar hacia un costado", edit: editSource });
  assert(editPrompt.includes("Sonreír y mirar hacia un costado")); assert(!editPrompt.includes(masterDirection));
  assert.equal(editPlan.preparationPolicy.roles.includes("art"), false);
  const worst = sceneModule.scenePrompt({ ...settings, directionAdjustment: "C".repeat(700) }, plan, { title: "T".repeat(180), brief: "B".repeat(1483) + "END_MASTER_BRIEF", refinement: "R".repeat(700), brand: { name: "Brand", description: "D".repeat(700), prohibited: "P".repeat(700) } });
  assert(worst.includes("END_MASTER_BRIEF")); assert(worst.length <= 12000); maxPrompt = Math.max(maxPrompt, worst.length);
  const validated = await referenceModule.validateSceneReferences(plan.referenceImages, plan.preparationPolicy, preparedFor(plan));
  assert.equal(validated.images[0], undefined); assert.equal(validated.audit.faceMasterReference, 1);
}
assert.throws(() => generationModule.referencePlan(sceneProduct, mainImage, schema.generationSettingsSchema.parse({ creativeMode: "editorial" })));
assert.throws(() => sceneModule.sceneSettings({ ...presetSettings[0], presetFingerprint: "changed" }));
assert.throws(() => generationModule.referencePlan(sceneProduct, mainImage, presetSettings[0], { image: pngFixture, productId: "other", presetId: people[0].id }));
assert.throws(() => generationModule.referencePlan(sceneProduct, mainImage, presetSettings[0], { image: pngFixture, productId: sceneProduct.id, presetId: people[1].id }));
const boundedSettings = { ...presetSettings[0], artReferences: Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: "Art", role: "style", image: pngFixture })), garmentReferences: { productId: sceneProduct.id, urls: [sceneProduct.images.nodes[1].url] } };
const bounded = generationModule.referencePlan(sceneProduct, mainImage, boundedSettings);
assert(bounded.referenceImages.length <= 14); assert.equal(bounded.productImages.length, 2);
const solo = generationModule.referencePlan(sceneProduct, mainImage, schema.generationSettingsSchema.parse({ creativeMode: "garment" }));
assert.equal(solo.preparationPolicy.faceMasterIndex, null); assert(solo.preparationPolicy.roles.every(role => role === "garment"));
console.log("Direct scene: all 13 presets, canonical original face/body, generated/native snapshots excluded, full art direction from first request, no approval gates, product-only mode and edit deltas passed. Largest prompt " + maxPrompt + "/12000.");

// Clothing extraction preserves sampled garment colors, never source face/skin/hair pixels.
const rgba = Uint8ClampedArray.from({ length: 6 * 4 }, (_, i) => i % 4 === 3 ? 255 : i * 7);
const categories = Uint8Array.from([3, 1, 2, 4, 4, 0]);
const garmentResult = referenceModule.garmentPixels(rgba, 3, 2, categories, 3, 2, [4]);
for (let pixel = 0; pixel < 6; pixel++) assert.deepEqual(Array.from(garmentResult.pixels.slice(pixel * 4, pixel * 4 + 4)), categories[pixel] === 4 ? Array.from(rgba.slice(pixel * 4, pixel * 4 + 4)) : [0, 0, 0, 0]);
assert.equal(garmentResult.coverage, 2 / 6);
assert.deepEqual(rgba, Uint8ClampedArray.from({ length: 24 }, (_, i) => i % 4 === 3 ? 255 : i * 7));
const protectedFace = referenceModule.garmentPixels(rgba, 3, 2, new Uint8Array(6).fill(4), 3, 2, [4], [{ x: 0, y: 0, width: .2, height: .2 }]);
assert.deepEqual(Array.from(protectedFace.pixels.slice(0, 4)), [0, 0, 0, 0]);
let localNetwork = 0;
globalThis.fetch = async () => { localNetwork++; throw new Error("Local preparation must not upload photos or generate"); };
const syntheticPlan = { version: "preset-scene-v1", presetId: "synthetic", faceMasterIndex: 0, roles: ["face", "body", "garment", "art", "canvas"] };
const hidden = [], encodedFrames = [], releasedFrames = [];
const runtime = {
  load: async source => ({ source, done: false }),
  faces: frame => frame.done ? [] : [{ x: .2, y: .05, width: .15, height: .2 }],
  hideFaces: frame => { hidden.push(frame.source); frame.done = true; },
  isolateGarment: frame => { frame.done = true; return { mode: "segmented", coverage: .3 }; },
  encode: frame => { encodedFrames.push(frame.source); return pngFixture; }, release: frame => releasedFrames.push(frame.source),
};
const syntheticSources = ["FACE", "BODY", "SHOPIFY", "ART", "CURRENT"];
const automatic = await referenceModule.collectSceneReferences(syntheticSources, syntheticPlan, runtime);
assert(!hidden.includes("FACE")); assert(!encodedFrames.includes("FACE")); assert.equal(releasedFrames.length, 5); assert.equal(localNetwork, 0);
await referenceModule.validateSceneReferences(syntheticSources, syntheticPlan, automatic);
await assert.rejects(() => referenceModule.collectSceneReferences(syntheticSources, syntheticPlan, { ...runtime, faces: () => [] }), referenceModule.SceneReferenceError);
await assert.rejects(() => referenceModule.collectSceneReferences(syntheticSources, syntheticPlan, { ...runtime, isolateGarment: () => { throw new Error("No garment found"); } }));
await assert.rejects(() => referenceModule.validateSceneReferences(syntheticSources, syntheticPlan, { ...automatic, entries: automatic.entries.slice(1) }));
await assert.rejects(() => referenceModule.validateSceneReferences(syntheticSources, syntheticPlan, { ...automatic, entries: automatic.entries.map((entry, index) => index === 0 ? { ...entry, image: pngFixture } : entry) }));
await assert.rejects(() => referenceModule.validateSceneReferences(syntheticSources, syntheticPlan, { ...automatic, entries: automatic.entries.map((entry, index) => index === 2 ? { ...entry, garmentMode: undefined } : entry) }));
const visionManifest = JSON.parse(await readFile(new URL("../public/vision/manifest.json", import.meta.url), "utf8"));
for (const asset of visionManifest.files) {
  const bytes = await readFile(new URL("../public/vision/" + asset.name, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), asset.sha256);
  if (asset.name.endsWith(".tflite")) assert.equal(bytes.subarray(4, 8).toString(), "TFL3");
}
console.log("Automatic preparation: garment RGB/alpha, source face removal, protected original master, released resources, failed-input stops and local model checksums passed. Detector/segmenter inference was stubbed.");

// The actual API and Magnific transport: one explicit paid POST, no fitting or confirmation.
process.env.MAGNIFIC_API_KEY = "test-only-magnific-key";
const { POST } = await import(await moduleUrl(new URL("../app/api/social/generations/route.ts", import.meta.url)));
const { GET } = await import(await moduleUrl(new URL("../app/api/social/generations/[id]/route.ts", import.meta.url)));
let paidPosts = 0, uploadRequests = 0, statusReads = 0;
const sentBodies = [], uploadedBuffers = [];
const transportProducts = new Map([[sceneProduct.id, sceneProduct]]);
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.includes(".myshopify.com") && url.endsWith("/admin/oauth/access_token")) return Response.json({ access_token: "test-token", expires_in: 86400 });
  if (url.includes(".myshopify.com")) { const id = JSON.parse(init.body).variables?.id; return Response.json({ data: { product: transportProducts.get(id) || sceneProduct } }); }
  if (url.endsWith("/uploads/request-url")) { uploadRequests++; return Response.json({ files: JSON.parse(init.body).files.map((_, i) => ({ upload_url: "https://upload.example.test/" + uploadRequests + "-" + i, asset_url: "https://cdn-magnific.com/" + uploadRequests + "-" + i + ".png", headers: {} })) }); }
  if (url.startsWith("https://upload.example.test/")) { uploadedBuffers.push(Buffer.from(init.body)); return new Response("", { status: 200 }); }
  if (url.endsWith("/nano-banana-pro") && init.method === "POST") { paidPosts++; sentBodies.push(JSON.parse(init.body)); return Response.json({ data: { task_id: crypto.randomUUID(), status: "CREATED" } }); }
  if (url.includes("/nano-banana-pro/") && (!init.method || init.method === "GET")) { statusReads++; return Response.json({ data: { task_id: "existing-task", status: "COMPLETED", generated: ["https://cdn-magnific.com/result.png"] } }); }
  throw new Error("Unexpected endpoint in offline test: " + url);
};
const requestFor = body => new Request("http://localhost/api/social/generations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function inputFor(settings, editSource) {
  const plan = generationModule.referencePlan(sceneProduct, mainImage, settings, editSource);
  return { requestId: crypto.randomUUID(), productId: sceneProduct.id, imageUrl: mainImage, brand: { name: SADAELS.name, description: SADAELS.description, direction: "", prohibited: SADAELS.prohibited, instructions: "" }, format: "portrait", layout: "editorial", brief: masterDirection, refinement: editSource ? "Cambiar la pose y el fondo" : "", generationSettings: settings, editSource, modelAssets: await assetsFor(plan), preparedReferences: preparedFor(plan), expectedModel: plan.model };
}
let lastReceipt;
for (const [index, settings] of presetSettings.entries()) {
  const body = await inputFor(settings), paidBefore = paidPosts;
  const response = await POST(requestFor(body)); assert.equal(response.status, 200);
  lastReceipt = await response.json();
  assert.equal(lastReceipt.stage, "campaign"); assert.equal(lastReceipt.requestPreview.purpose, "preset-scene-v1");
  assert.equal(lastReceipt.requestPreview.referencePreparation.presetId, people[index].id); assert.equal(lastReceipt.requestPreview.referencePreparation.faceMasterReference, 1);
  assert.equal(paidPosts, paidBefore + 1); assert(sentBodies.at(-1).prompt.includes(masterDirection));
  assert(sentBodies.at(-1).reference_images.every(reference => reference.image !== mainImage));
  assert(!("referencePreparation" in sentBodies.at(-1))); assert(!("faceIsolation" in sentBodies.at(-1)));
  assert(schema.generationRequestPreviewSchema.safeParse(lastReceipt.requestPreview).success);
  if (index === 0) {
    const faceBytes = await readFile(new URL("../public" + people[0].faceDetail, import.meta.url));
    assert.deepEqual(uploadedBuffers[0], faceBytes, "The original face is uploaded byte-for-byte");
    assert.deepEqual(uploadedBuffers[3], Buffer.from(pngFixture.split(",")[1], "base64"), "The Shopify reference is replaced by the clothing-only input");
    const repeat = await POST(requestFor(body)); assert.equal(repeat.status, 200); assert.equal(paidPosts, paidBefore + 1);
    assert.equal((await POST(requestFor({ ...body, brief: "Changed" }))).status, 409);
  }
}
const good = await inputFor(presetSettings[0]), beforeInvalid = [paidPosts, uploadRequests];
const missing = structuredClone(good); delete missing.preparedReferences;
assert.equal((await POST(requestFor(missing))).status, 400);
const stale = structuredClone(good); stale.requestId = crypto.randomUUID(); stale.preparedReferences.entries[0].sourceHash = "0".repeat(64);
assert.equal((await POST(requestFor(stale))).status, 400);
const masterOverride = structuredClone(good); masterOverride.requestId = crypto.randomUUID(); masterOverride.preparedReferences.entries[0].image = pngFixture;
assert.equal((await POST(requestFor(masterOverride))).status, 400);
assert.deepEqual([paidPosts, uploadRequests], beforeInvalid);
assert.equal((await POST(requestFor({ ...good, requestId: crypto.randomUUID(), performanceProof: true }))).status, 400);
const preview = await POST(requestFor({ ...good, requestId: crypto.randomUUID(), previewOnly: true })); assert.equal(preview.status, 200); assert.equal(paidPosts, beforeInvalid[0]);
const editBody = await inputFor(presetSettings[0], { image: pngFixture, productId: sceneProduct.id, presetId: people[0].id, stage: "campaign" });
const edited = await POST(requestFor(editBody)); assert.equal(edited.status, 200);
assert.equal((await edited.json()).requestPreview.purpose, "preset-scene-edit-v1");
assert(sentBodies.at(-1).prompt.includes("Cambiar la pose y el fondo")); assert(!sentBodies.at(-1).prompt.includes(masterDirection));
const paidBeforeGet = paidPosts;
const queried = await GET(new Request("http://localhost/api/social/generations/existing-task?model=nano-banana-pro"), { params: Promise.resolve({ id: "existing-task" }) });
assert.equal(queried.status, 200); assert.equal(paidPosts, paidBeforeGet); assert(statusReads > 0);
console.log("API/transport: all 13 presets generate the art-directed scene without approvals, Shopify clothing replacement, immutable facial bytes, idempotency, pre-upload source guards, zero-generation preview, delta edits and read-only existing-task recovery passed. Provider calls mocked.");

// The first and subsequent batch pieces use exactly the same request as generating each alone.
const parityProducts = [1, 2, 3].map(number => schema.productSchema.parse({ ...sceneProduct, id: "gid://shopify/Product/120" + number, title: "Prenda " + number, images: { ...sceneProduct.images, nodes: [0, 1].map(view => ({ ...sceneProduct.images.nodes[0], id: "photo-" + number + "-" + view, url: "https://cdn.shopify.com/s/files/1/parity-" + number + "-" + view + ".png" })) } }));
parityProducts.forEach(item => transportProducts.set(item.id, item));
const sharedSettings = { ...presetSettings[0], editRegion: { x: .1, y: .1, width: .2, height: .3 }, directionAdjustment: "Luz suave", artReferences: [{ id: "art", name: "Luz editorial", role: "style", image: pngFixture }], garmentReferences: { productId: parityProducts[0].id, urls: [parityProducts[0].images.nodes[1].url] } };
const settingsJSON = JSON.stringify(sharedSettings);
const campaignInput = { products: parityProducts, primaryProduct: parityProducts[1], primaryImage: parityProducts[1].images.nodes[1].url, photos: { [parityProducts[0].id]: parityProducts[0].images.nodes[0].url, [parityProducts[2].id]: parityProducts[2].images.nodes[1].url }, brand: SADAELS, format: "portrait", settings: sharedSettings, brief: masterDirection, directionName: "Prueba de lote", contentType: "Campaña editorial", approach: "Editorial", textMode: "none", customText: "" };
const parityPieces = createCampaignPieces(campaignInput);
assert.deepEqual(parityPieces.map(piece => piece.product.id), parityProducts.map(item => item.id));
assert.equal(parityPieces[1].composition.productImage, parityProducts[1].images.nodes[1].url);
assert.equal(parityPieces[2].composition.productImage, parityProducts[2].images.nodes[1].url);
for (const piece of parityPieces) {
  const alone = createCampaignPieces({ ...campaignInput, products: [piece.product], primaryProduct: piece.product, primaryImage: piece.composition.productImage })[0];
  const batchRequest = projectGenerationRequest(piece, piece.generationSettings, { newScene: true }), singleRequest = projectGenerationRequest(alone, alone.generationSettings, { newScene: true });
  assert.deepEqual(batchRequest.input, singleRequest.input); assert.deepEqual(batchRequest.plan, singleRequest.plan);
  assert.equal(piece.generationSettings.editRegion, null); assert.equal(piece.generationSettings.modelPresetId, people[0].id);
  if (piece.product.id !== parityProducts[0].id) assert.equal(piece.generationSettings.garmentReferences, undefined, "Another garment's photo settings cannot leak into this piece");
  const beforeCalls = paidPosts, beforeBytes = uploadedBuffers.length;
  const response = await POST(requestFor({ ...batchRequest.input, requestId: crypto.randomUUID(), modelAssets: await assetsFor(batchRequest.plan), preparedReferences: preparedFor(batchRequest.plan) }));
  assert.equal(response.status, 200); const receipt = await response.json();
  assert.equal(paidPosts, beforeCalls + 1); assert.equal(receipt.requestPreview.referencePreparation.presetId, people[0].id); assert.equal(receipt.requestPreview.referencePreparation.faceMasterReference, 1);
  assert.deepEqual(uploadedBuffers[beforeBytes], await readFile(new URL("../public" + people[0].faceDetail, import.meta.url)), "The first and every subsequent piece upload the same original facial bytes");
  const batchBody = sentBodies.at(-1);
  const singleResponse = await POST(requestFor({ ...singleRequest.input, requestId: crypto.randomUUID(), modelAssets: await assetsFor(singleRequest.plan), preparedReferences: preparedFor(singleRequest.plan) }));
  assert.equal(singleResponse.status, 200); const singleBody = sentBodies.at(-1);
  assert.equal(batchBody.prompt, singleBody.prompt); assert.equal(batchBody.resolution, "2K"); assert.equal(batchBody.aspect_ratio, singleBody.aspect_ratio);
  assert.deepEqual(batchBody.reference_images.map(({ text, mime_type }) => ({ text, mime_type })), singleBody.reference_images.map(({ text, mime_type }) => ({ text, mime_type })));
}
assert.equal(JSON.stringify(sharedSettings), settingsJSON);
parityPieces[0].generationSettings.artReferences[0].name = "Cambio local";
assert.equal(parityPieces[1].generationSettings.artReferences[0].name, "Luz editorial", "Queued settings do not share mutable reference objects");
assert.throws(() => createCampaignPieces({ ...campaignInput, primaryImage: parityProducts[0].images.nodes[0].url }));
assert.throws(() => projectGenerationRequest(parityPieces[1], sharedSettings, { newScene: true }), /otra prenda/);
assert.equal(projectGenerationRequest({ ...parityPieces[1], creativeBrief: "" }, parityPieces[1].generationSettings, { newScene: true }).input.brief, "", "An unrelated UI direction cannot replace the saved brief");
console.log("Batch parity: 3 different products, first and subsequent requests equal to individual generation, original face bytes, own garment photos, isolated settings, art direction, 2K and reference roles passed with mocked provider calls.");

// Local library and histories remain editable and durable.
const directionsModule = await import(await moduleUrl(new URL("../lib/social/art-direction-library.ts", import.meta.url)));
{
  // Campaign consistency: a fixed look, one app-assigned variation per piece, and a request-only anchor image.
  const builtIns = await import(await moduleUrl(new URL("../lib/social/directions.ts", import.meta.url)));
  const lookModule = await import(await moduleUrl(new URL("../lib/social/campaign-look.ts", import.meta.url)));
  const catalog = JSON.parse(await readFile(new URL("../lib/social/model-catalog.json", import.meta.url), "utf8"));
  const lookSettings = generationModule.modelPresetSettings(schema.generationSettingsSchema.parse({}), [catalog[0].faceDetail, catalog[0].face, catalog[0].body], catalog[0].name, catalog[0].id);
  const lookPlan = generationModule.referencePlan(sceneProduct, mainImage, lookSettings);
  const section = (prompt, from, to) => prompt.split(from)[1].split(to)[0];
  for (const direction of builtIns.BUILT_IN_DIRECTIONS) {
    assert(direction.instructions.length <= 1500); assert(sceneModule.parseDirectionRecipe(direction.instructions), "Built-in directions must be structured");
    const [first, second] = [0, 1].map(variation => sceneModule.scenePrompt(lookSettings, lookPlan, { title: sceneProduct.title, brief: direction.instructions, variation }));
    assert.equal(section(first, "CAMPAIGN LOOK", "THIS IMAGE"), section(second, "CAMPAIGN LOOK", "THIS IMAGE"));
    assert.notEqual(section(first, "THIS IMAGE", "LIGHT:"), section(second, "THIS IMAGE", "LIGHT:")); assert(!first.includes("|"));
    assert.equal(first, sceneModule.scenePrompt(lookSettings, lookPlan, { title: sceneProduct.title, brief: direction.instructions, variation: 0 }), "A piece keeps its scene when regenerated");
    assert(first.length < 3200, "Structured prompt grew: " + first.length);
  }
  assert.equal(sceneModule.parseDirectionRecipe("Texto libre: sin formato\nOtra línea"), null);
  assert.equal(directionsModule.loadArtDirections([{ ...builtIns.SOLAR_POETRY, instructions: builtIns.LEGACY_BUILT_IN_INSTRUCTIONS[1] }]).find(item => item.name === "Solar poetry").instructions, builtIns.SOLAR_POETRY.instructions);
  const anchored = lookModule.withCampaignLook(lookSettings, pngFixture, "Otra prenda"), anchoredPlan = generationModule.referencePlan(sceneProduct, mainImage, anchored);
  assert.equal(lookSettings.artReferences.length, 0); assert.equal(anchoredPlan.campaignLookReference, anchoredPlan.referenceImages.length);
  assert.equal(anchoredPlan.preparationPolicy.roles.at(-1), "art"); assert.equal(lookPlan.campaignLookReference, null);
  const anchoredPrompt = sceneModule.scenePrompt(anchored, anchoredPlan, { title: sceneProduct.title, brief: masterDirection });
  assert(anchoredPrompt.includes(`Image ${anchoredPlan.campaignLookReference} is an earlier image of this campaign`)); assert(!anchoredPrompt.includes("Art references"));
  assert.equal(lookModule.withCampaignLook(anchored, pngFixture, "x").artReferences.length, 1);
  const piece = (id, generatedImage, aiReviewed = false) => ({ id, composition: { generatedImage, aiReviewed }, generation: undefined });
  assert.equal(lookModule.campaignLookSource([piece("a", null), piece("b", pngFixture), piece("c", pngFixture, true)], "a").id, "c");
  assert.equal(lookModule.campaignLookSource([piece("a", pngFixture), piece("b", pngFixture)], "a").id, "b"); assert.equal(lookModule.campaignLookSource([piece("a", pngFixture)], "a"), null);
  const editWithLook = generationModule.referencePlan(sceneProduct, mainImage, anchored, { image: pngFixture, productId: sceneProduct.id, presetId: catalog[0].id, stage: "campaign" });
  assert.equal(editWithLook.campaignLookReference, null);
  console.log("Campaign consistency: fixed look text, per-piece scene rotation, stable regeneration, legacy built-in upgrade, request-only anchor and adjustment exclusion passed.");
}
const { artDirectionSettings } = await import(await moduleUrl(new URL("../lib/social/art-direction.ts", import.meta.url)));
const custom = directionsModule.createArtDirection({ name: "Noche de verano", recipe: { scene: "Calle mojada con un auto antiguo", lighting: "Flash directo con ambiente nocturno", pose: "Mirada lateral y paso natural", camera: "Cuerpo entero", palette: "Rojo en los objetos", details: "Reflejos coherentes" } });
assert(custom.instructions.includes("Iluminación: Flash directo")); assert(custom.instructions.length <= 1500);
assert.equal(custom.generationSettings, undefined);
const library = directionsModule.upsertArtDirection(directionsModule.loadArtDirections(null), custom);
assert(directionsModule.loadArtDirections([null, { name: "incomplete legacy style" }, custom]).some(direction => direction.id === custom.id), "Invalid optional legacy styles cannot block valid saved directions or the app startup");
assert.throws(() => directionsModule.upsertArtDirection(library, { ...custom, id: crypto.randomUUID() }));
const changedArt = artDirectionSettings(presetSettings[0], custom); assert.equal(changedArt.modelPresetId, people[0].id); assert.equal(changedArt.targetModelImage, people[0].faceDetail);
const baseProject = { ...sceneProject(presetSettings[0], pngFixture, "saved-piece"), generation: { taskId: lastReceipt.taskId, model: lastReceipt.model, stage: "campaign", status: "completed", requestPreview: lastReceipt.requestPreview } };
const versionPaidBefore = paidPosts;
const firstVersion = checkpointProject({ ...baseProject, generation: { ...baseProject.generation, taskId: "version-one" } });
const firstId = firstVersion.version.id, firstSavedJSON = JSON.stringify(firstVersion);
const pendingSecond = startGenerationVersion(firstVersion, { taskId: "version-two", model: "nano-banana-pro", stage: "campaign", status: "pending" }, { instruction: "Cambiar la expresión" });
assert.equal(pendingSecond.version.parentId, firstId); assert.equal(projectVersions(pendingSecond).find(item => item.current).composition.generatedImage, null, "The parent's displayed image is never attributed to an unfinished child");
assert.throws(() => restoreVersion(pendingSecond, firstId), /termine la tarea/);
const secondVersion = checkpointProject({ ...pendingSecond, creativeBrief: "Otra dirección de arte", brand: { ...baseProject.brand, name: "Otra marca" }, generationSettings: presetSettings[1], composition: { ...pendingSecond.composition, generatedImage: pngFixture, text: "Segunda versión", productImage: sceneProduct.images.nodes[1].url }, generation: { ...pendingSecond.generation, status: "completed" } });
const secondId = secondVersion.version.id;
const selectedFirst = restoreVersion(secondVersion, firstId);
assert.equal(selectedFirst.generation.taskId, "version-one"); assert.equal(selectedFirst.brand.name, baseProject.brand.name); assert.equal(selectedFirst.creativeBrief, baseProject.creativeBrief);
assert.equal(selectedFirst.composition.productImage, mainImage); assert.equal(selectedFirst.generationSettings.modelPresetId, presetSettings[0].modelPresetId);
const resumedEditPlan = generationModule.referencePlan(selectedFirst.product, selectedFirst.composition.productImage, selectedFirst.generationSettings, { image: selectedFirst.composition.generatedImage, productId: selectedFirst.product.id, presetId: selectedFirst.generationSettings.modelPresetId, stage: "campaign" });
assert.equal(resumedEditPlan.referenceImages[0], selectedFirst.composition.generatedImage); assert.equal(resumedEditPlan.referenceImages[1], people[0].faceDetail); assert.equal(resumedEditPlan.productImages[0], mainImage, "A restored branch uses its own canvas, preset and Shopify photo");
assert.equal(selectedFirst.previousVersions.length, 2, "Selecting a version retains the version being left");
const pendingBranch = startGenerationVersion(selectedFirst, { taskId: "version-three", model: "nano-banana-pro", stage: "campaign", status: "pending" }, { instruction: "Mirar hacia la izquierda" });
assert.equal(pendingBranch.version.parentId, firstId); assert.equal(pendingBranch.version.number, 3);
let branchingProject = checkpointProject({ ...pendingBranch, composition: { ...pendingBranch.composition, generatedImage: pngFixture, text: "Otra variante desde la primera" }, generation: { ...pendingBranch.generation, status: "completed" } });
assert.equal(branchingProject.previousVersions.length, 3); assert.equal(projectVersions(branchingProject).find(item => item.current).parentNumber, 1);
for (const id of [secondId, firstId, pendingBranch.version.id, secondId]) { branchingProject = restoreVersion(branchingProject, id); assert.equal(branchingProject.previousVersions.length, 3, "Repeated switches never consume or duplicate archived states"); }
assert.equal(branchingProject.brand.name, "Otra marca");
const localEdits = { ...restoreVersion(branchingProject, firstId), composition: { ...firstVersion.composition, text: "Texto que también se conserva" } };
branchingProject = restoreVersion(localEdits, secondId);
const editedSnapshot = branchingProject.previousVersions.find(item => item.composition.text === "Texto que también se conserva");
assert(editedSnapshot); assert.equal(editedSnapshot.version.parentId, firstId);
assert.equal(restoreVersion(branchingProject, editedSnapshot.version.id).composition.text, "Texto que también se conserva");
for (let i = 0; i < 5; i++) {
  const pending = startGenerationVersion(branchingProject, { taskId: "more-variants-" + i, model: "nano-banana-pro", status: "pending", stage: "campaign" }, { instruction: "Otra variación " + i });
  branchingProject = checkpointProject({ ...pending, generation: { ...pending.generation, status: "completed" }, composition: { ...pending.composition, generatedImage: pngFixture } });
}
assert.equal(branchingProject.previousVersions.length, 9); assert.equal(schema.projectSchema.parse(branchingProject).previousVersions.length, 9, "History is not silently truncated to three snapshots");
const unavailableVersion = { ...startGenerationVersion(branchingProject, { taskId: "created-but-unavailable", model: "nano-banana-pro", status: "pending", stage: "campaign", resultAvailable: true, downloadError: "CDN unavailable" }), composition: { ...branchingProject.composition } };
const leaveUnavailable = restoreVersion(unavailableVersion, firstId);
const paidSnapshot = leaveUnavailable.previousVersions.find(item => item.generation?.taskId === "created-but-unavailable");
assert(paidSnapshot); assert.equal(paidSnapshot.composition.generatedImage, null); assert.equal(paidSnapshot.generation.downloadError, "CDN unavailable");
assert.equal(JSON.stringify(firstVersion), firstSavedJSON, "Snapshots are never mutated by branches or restoration");
assert.equal(paidPosts, versionPaidBefore, "Checkpointing and selecting a base never contact the generation provider");
const legacyHistory = schema.projectSchema.parse({ ...baseProject, previousVersions: [{ composition: baseProject.composition, generationSettings: presetSettings[0], generation: { ...baseProject.generation, taskId: "legacy-other" }, updatedAt: baseProject.updatedAt }] });
const migratedHistory = checkpointProject(legacyHistory); assert.equal(migratedHistory.previousVersions.length, 2); assert(migratedHistory.previousVersions.every(item => item.version?.id));
console.log("Version branches: arbitrary selection, preserved siblings/local edits/context, correct parent canvas and preset, pending-task guard, unavailable paid tasks, 9 retained versions and legacy migration passed without paid calls.");
let batchRows = ["pant", "short", "skirt"].map(id => ({ ...sceneProject(presetSettings[0], undefined, id), product: { ...sceneProduct, id: "gid://shopify/Product/" + id } }));
const batchOrder = [];
while (workflowModule.campaignWorkflow(batchRows).kind === "generate") {
  const id = workflowModule.campaignWorkflow(batchRows).generateIds[0]; batchOrder.push(id);
  batchRows = batchRows.map(piece => piece.id === id ? { ...piece, generation: { taskId: "existing-" + id, model: "nano-banana-pro", status: "pending", stage: "campaign" } } : piece);
  const waiting = workflowModule.campaignWorkflow(batchRows); assert.equal(waiting.kind, "open"); assert.deepEqual(waiting.generateIds, [], "A submitted image is consulted before another paid submission");
  const failedRows = batchRows.map(piece => piece.id === id ? { ...piece, generation: { ...piece.generation, status: "failed" } } : piece);
  assert.deepEqual(workflowModule.campaignWorkflow(failedRows).generateIds, [], "A provider failure stops the batch plan instead of silently creating more images");
  batchRows = batchRows.map(piece => piece.id === id ? { ...piece, composition: { ...piece.composition, generatedImage: pngFixture, aiReviewed: false }, generation: { ...piece.generation, status: "completed" } } : piece);
}
assert.deepEqual(batchOrder, ["pant", "short", "skirt"]); assert.equal(new Set(batchOrder).size, 3);
assert(batchRows.every(piece => piece.generationSettings.modelPresetId === presetSettings[0].modelPresetId && !piece.composition.aiReviewed));
assert.equal(workflowModule.campaignWorkflow(batchRows).kind, "download", "All selected garments finish without a first-image approval gate");
const downloadPending = { ...baseProject, composition: { ...baseProject.composition, generatedImage: null }, generation: { ...baseProject.generation, status: "pending", resultAvailable: true, downloadError: "El servidor rechazó el archivo." } };
assert.equal(workflowModule.pieceWorkflow(downloadPending).phase, "pending");
assert(workflowModule.pieceWorkflow(downloadPending).title.includes("imagen está creada"));
assert.equal(workflowModule.campaignWorkflow([downloadPending]).kind, "open");
assert.equal(snapshotVersions(downloadPending)[0].generation.taskId, downloadPending.generation.taskId, "An unavailable paid result keeps its task ID in history before an explicit new version");
const changedPerson = updateProjectCasting(baseProject, presetSettings[1]);
const alternatePhoto = selectGarmentPhoto(baseProject, sceneProduct.images.nodes[1].url);
assert.equal(alternatePhoto.composition.generatedImage, null); assert.equal(alternatePhoto.composition.productImage, sceneProduct.images.nodes[1].url);
assert.equal(alternatePhoto.generationSettings.modelPresetId, baseProject.generationSettings.modelPresetId);
assert.equal(alternatePhoto.previousVersions[0].composition.productImage, mainImage);
assert.equal(alternatePhoto.previousVersions[0].composition.generatedImage, pngFixture);
assert.throws(() => selectGarmentPhoto(baseProject, "https://cdn.shopify.com/s/files/1/other-product.jpg"));
assert.equal(changedPerson.composition.generatedImage, null); assert.equal(changedPerson.previousVersions[0].composition.generatedImage, pngFixture);
assert.equal(restorePreviousVersion(changedPerson).generationSettings.modelPresetId, people[0].id);
assert.equal(snapshotVersions(baseProject).length, 1);
const { indexedDB: fakeDB } = await import("fake-indexeddb");
globalThis.indexedDB = fakeDB;
const memorySettings = new Map();
globalThis.localStorage = { getItem: key => memorySettings.get(key) ?? null, setItem: (key, value) => memorySettings.set(key, String(value)), removeItem: key => memorySettings.delete(key) };
const storageModule = await import(await moduleUrl(new URL("../lib/social/storage.ts", import.meta.url)));
await storageModule.saveSessionData("directions", library);
const reloadedDirections = directionsModule.loadArtDirections(await storageModule.loadSessionData("directions"));
assert.deepEqual(reloadedDirections.find(value => value.id === custom.id).recipe, custom.recipe);
await storageModule.saveStoredProject(baseProject);
await storageModule.saveStoredProject({ ...branchingProject, id: "branching-history" });
const persistedBranches = (await storageModule.loadSocialStorage()).projects.find(value => value.id === "branching-history");
assert.equal(persistedBranches.previousVersions.length, 9); assert.equal(restoreVersion(persistedBranches, firstId).generation.taskId, "version-one");
const savedProjects = await storageModule.loadSocialStorage();
assert(savedProjects.projects.some(value => value.id === baseProject.id && value.generation.requestPreview.referencePreparation.version === "preset-scene-v1"));
const legacy = schema.projectSchema.parse({ ...baseProject, id: "legacy-piece", generation: { ...baseProject.generation, stage: "fitting" }, generationSettings: { ...presetSettings[0], approvedFitting: { productId: sceneProduct.id, presetId: people[0].id, image: pngFixture } } });
await storageModule.saveStoredProject(legacy);
await storageModule.saveStoredProject({ ...downloadPending, id: "download-pending" });
assert((await storageModule.loadSocialStorage()).projects.some(value => value.id === "download-pending" && value.generation.resultAvailable && value.generation.downloadError));
assert.equal(workflowModule.pieceWorkflow(legacy).phase, "scene-needed");
assert.equal(reviewGenerationAction(legacy, "").disabled, false);
await storageModule.deleteStoredProject(baseProject.id);
assert(!(await storageModule.loadSocialStorage()).projects.some(value => value.id === baseProject.id));
console.log("Art directions/history: structured creation, duplicate protection, saved/reloaded recipes, independent casting, recoverable previous versions, persisted request audit and legacy project readability passed. No live API calls; output identity and actual segmentation quality are not certified.");
