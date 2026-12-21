import assert from "node:assert/strict";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Render the real UI without a browser or network. Keep the transpiled mirror under ignored work/.
const root = fileURLToPath(new URL("../", import.meta.url));
const build = resolve(root, "work", "campaign-ui-check");
const modules = new Map();
async function moduleFile(path) {
  path = resolve(path);
  if (modules.has(path)) return modules.get(path);
  const output = resolve(build, relative(root, path).replace(/\.(?:tsx?|json)$/, ".mjs"));
  modules.set(path, output);
  await mkdir(dirname(output), { recursive: true });
  const text = await readFile(path, "utf8");
  let code = path.endsWith(".json") ? `export default ${text};` : ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  code = code.replace(/import\s+["'][^"']+\.css["'];?/g, "");
  for (const match of [...code.matchAll(/from\s+["']([^"']+)["']/g)]) {
    const specifier = match[1];
    if (!specifier.startsWith("@/") && !specifier.startsWith(".")) continue;
    const base = specifier.startsWith("@/") ? resolve(root, specifier.slice(2)) : resolve(dirname(path), specifier);
    let source;
    for (const candidate of /\.(?:json|tsx?)$/.test(base) ? [base] : [`${base}.tsx`, `${base}.ts`]) {
      try { await access(candidate); source = candidate; break; } catch { /* try the next extension */ }
    }
    if (!source) throw new Error(`Unresolved UI import ${specifier} from ${path}`);
    code = code.replace(match[0], `from ${JSON.stringify(pathToFileURL(await moduleFile(source)).href)}`);
  }
  await writeFile(output, code);
  return output;
}
async function load(path) { return import(pathToFileURL(await moduleFile(resolve(root, path))).href); }

try {
  const schema = await load("lib/social/schema.ts");
  const { SADAELS } = await load("lib/social/brands.ts");
  const { editorialPresets, compose } = await load("lib/social/presets.ts");
  const { sceneSettings } = await load("lib/social/scene-generation.ts");
  const { PersonSetup } = await load("components/social/PersonSetup.tsx");
  const { ArtDirectionSetup } = await load("components/social/ArtDirectionSetup.tsx");
  const { NewArtDirectionForm } = await load("components/social/NewArtDirectionForm.tsx");
  const { ReviewWorkspace } = await load("components/social/ReviewWorkspace.tsx");
  const { PostEditor } = await load("components/social/PostEditor.tsx");
  const { ModelPresets } = await load("components/social/ModelPresets.tsx");
  const { FlowProgress } = await load("components/social/FlowProgress.tsx");
  const { CampaignBoard } = await load("components/social/CampaignBoard.tsx");
  const { ChangeRequestForm } = await load("components/social/ChangeRequestForm.tsx");
  const { VersionRecovery } = await load("components/social/VersionRecovery.tsx");
  const { checkpointProject, startGenerationVersion } = await load("lib/social/incremental-edit.ts");
  const person = JSON.parse(await readFile(resolve(root, "lib/social/model-catalog.json"), "utf8"))[0];
  const image = "data:image/png;base64,AA==", garment = "https://cdn.shopify.com/s/files/1/ui-garment.png";
  const product = schema.productSchema.parse({ id: "gid://shopify/Product/999", title: "Prenda de prueba", description: "", handle: "test", productType: "Vestido", vendor: "Sadaels", status: "ACTIVE", tags: [], images: { nodes: [{ id: "image", url: garment, altText: null, width: 1080, height: 1350 }], pageInfo: { hasNextPage: false } }, variants: { nodes: [], pageInfo: { hasNextPage: false } }, collections: { nodes: [], pageInfo: { hasNextPage: false } } });
  const master = "PRIVATE_MASTER_SENTINEL: internal instructions that must not be exposed.";
  const change = "Cambiar el rojo del entorno a verde";
  const settings = sceneSettings(schema.generationSettingsSchema.parse({ creativeMode: "new-model", modelPresetId: person.id, directionAdjustment: change }));
  const concept = { ...editorialPresets(product, SADAELS, "", true)[0], name: "Dirección guardada" }, now = new Date().toISOString();
  const project = schema.projectSchema.parse({ id: "ui-piece", product, brand: SADAELS, concept, composition: { ...compose(concept, garment, SADAELS, "portrait"), generatedImage: image, aiReviewed: false }, generationSettings: settings, creativeBrief: master, generation: { taskId: "ui-task", model: "nano-banana-pro", status: "completed", stage: "campaign" }, createdAt: now, updatedAt: now });
  const noop = () => {}, render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
  let network = 0;
  globalThis.fetch = async () => { network++; throw new Error("Rendering must never generate or upload"); };
  const personHTML = render(PersonSetup, { products: [product], format: "portrait", settings, disabled: false, uploading: false, onChange: noop, onUploading: noop, onError: noop, onBack: noop, onContinue: noop });
  assert(personHTML.includes("Usar un preset")); assert(!personHTML.includes("Persona de Shopify")); assert(!personHTML.includes("entrenar"));
  const presetHTML = render(ModelPresets, { settings, disabled: false, onChange: noop, onError: noop });
  assert(presetHTML.includes(person.faceDetail)); assert(presetHTML.includes(person.body)); assert(!presetHTML.includes("validada")); assert(!presetHTML.includes("Entrenar"));
  const artProps = { brand: SADAELS, product, productCount: 2, image: garment, format: "portrait", instructions: master, directionName: concept.name, directions: [{ name: concept.name, summary: "Estilo editorial guardado", instructions: master, contentType: "Campaña editorial", approach: "Editorial" }], settings, disabled: false, editing: false, onDirection: noop, onCreateDirection: async () => {}, onChange: noop, onError: noop, onImage: noop, onBack: noop, onPrepare: noop };
  const artHTML = render(ArtDirectionSetup, artProps);
  assert(!artHTML.includes(master)); assert(artHTML.includes(change)); assert(artHTML.includes("Generar 2 composiciones")); assert(artHTML.includes("Crear tu propia dirección")); assert(artHTML.includes("Sin vista previa"));
  const threeProductsHTML = render(ArtDirectionSetup, { ...artProps, productCount: 3 });
  assert(threeProductsHTML.includes("Generar 3 composiciones")); assert(threeProductsHTML.includes("Cada imagen usa créditos"));
  const garmentChoicesHTML = render(ArtDirectionSetup, { ...artProps, products: [product, { ...product, id: "other-product", title: "Otra prenda" }], photos: {}, onProduct: noop });
  assert(garmentChoicesHTML.includes("Fotos de cada prenda")); assert(garmentChoicesHTML.includes("Elegir foto de Otra prenda"));
  const singleProductHTML = render(ArtDirectionSetup, { ...artProps, productCount: 1 });
  assert(singleProductHTML.includes("Generar composición")); assert(!singleProductHTML.includes("Generar 2 composiciones"));
  const editingDirectionHTML = render(ArtDirectionSetup, { ...artProps, productCount: 3, editing: true });
  assert(editingDirectionHTML.includes("Generar nueva composición")); assert(!editingDirectionHTML.includes("Generar 3 composiciones"));
  const formHTML = render(NewArtDirectionForm, { disabled: false, onSave: async () => {}, onCancel: noop });
  for (const label of ["Nombre de la dirección", "Lugar y escena", "Luz y clima", "Pose, expresión y actitud", "Plano y encuadre", "Colores del entorno", "Objetos y otros detalles", "Guardar y usar dirección"]) assert(formHTML.includes(label));
  assert(!formHTML.includes(master)); assert(formHTML.includes("No genera imágenes ni usa créditos"));
  const reviewProps = { project, disabled: false, generating: false, refinement: "", action: { disabled: false, label: "Generar composición" }, onRefinement: noop, onGenerate: noop, onRegenerateScene: noop, onApprove: noop, onBack: noop, onDirection: noop, onProject: noop, onSettingsChange: noop, onUploading: noop, onConsult: noop, onError: noop };
  const reviewHTML = render(ReviewWorkspace, reviewProps);
  const originalVersion = checkpointProject(project);
  const nextVersion = startGenerationVersion(originalVersion, { taskId: "ui-variant", model: "nano-banana-pro", status: "pending", stage: "campaign" }, { instruction: "Cambiar solo la mirada" });
  const versioned = checkpointProject({ ...nextVersion, generation: { ...nextVersion.generation, status: "completed" }, composition: { ...nextVersion.composition, generatedImage: image } });
  const versionsHTML = render(VersionRecovery, { project: versioned, disabled: false, onChange: noop });
  for (const label of ["Versión 1", "Versión 2", "Basada en versión 1", "Cambiar solo la mirada", "Trabajar desde esta versión", "En uso", "Cambiar de versión no usa créditos"]) assert(versionsHTML.includes(label));
  assert(!versionsHTML.includes(master)); assert.equal((versionsHTML.match(/data-current="true"/g) || []).length, 1);
  const firstVersionHTML = render(VersionRecovery, { project: originalVersion, disabled: false, onChange: noop });
  assert(firstVersionHTML.includes("Esta es tu primera versión"));
  for (const label of ["Pedir un ajuste general", "Comentar sobre la imagen", "Crear otra composición", "Aprobar y continuar", "Ampliar imagen", "Versiones y variaciones", "Fuentes y referencias"]) assert(reviewHTML.includes(label));
  for (const removed of ["PRIVATE_MASTER_SENTINEL", "Confirmar persona y prenda", "Revisar y crear", "Prueba de vestuario", "Aprobar vestuario"]) assert(!reviewHTML.includes(removed));
  const uncreated = { ...project, composition: { ...project.composition, generatedImage: null }, generation: undefined };
  const emptyHTML = render(ReviewWorkspace, { ...reviewProps, project: uncreated });
  assert(emptyHTML.includes("Generar composición")); assert(!emptyHTML.includes("Validar"));
  const preparingHTML = render(ReviewWorkspace, { ...reviewProps, generating: true, preparing: true });
  assert(preparingHTML.includes("Separando ropa y preparando el preset")); assert(preparingHTML.includes("todavía no se envió la tarea"));
  const pendingHTML = render(ReviewWorkspace, { ...reviewProps, project: { ...project, generation: { ...project.generation, status: "pending" } } });
  assert(pendingHTML.includes("Consultar resultado")); assert(!pendingHTML.includes("Pedir un ajuste"));
  const downloadHTML = render(ReviewWorkspace, { ...reviewProps, project: { ...project, generation: { ...project.generation, status: "pending", resultAvailable: true, downloadError: "Descarga rechazada" } } });
  assert(downloadHTML.includes("La imagen está creada. Falta recuperarla.")); assert(downloadHTML.includes("Recuperar imagen · sin generar")); assert(downloadHTML.includes("Tarea: ui-task")); assert(downloadHTML.includes("Crear otra versión · usa créditos"));
  assert(!downloadHTML.includes("Generar composición · usa créditos"), "Unavailable results default to recovering the same task, not generating again");
  const downloadingHTML = render(ReviewWorkspace, { ...reviewProps, generating: true, project: { ...project, generation: { ...project.generation, status: "pending", resultAvailable: true } } });
  assert(downloadingHTML.includes("Descargando tu imagen")); assert(!downloadingHTML.includes("Creando tu imagen"));
  const flowHTML = render(FlowProgress, { current: "scene", withFitting: true });
  assert(flowHTML.includes("Paso 4 de 4")); assert(!flowHTML.includes("Vestuario")); assert(flowHTML.includes('aria-current="step"'));
  const boardHTML = render(CampaignBoard, { pieces: [uncreated, { ...project, id: "second" }], busy: false, generating: false, queued: 0, sessionReady: true, directionName: concept.name, onDirectionName: noop, onOpen: noop, onGenerate: noop, onStop: noop, onDownload: noop, onDownloadPiece: noop, onSaveDirection: noop, onCreate: noop });
  assert(boardHTML.includes("Generar 1 composición")); assert(boardHTML.includes("Descargar")); assert(!boardHTML.includes("Completá primero")); assert(!boardHTML.includes("Aprobar"));
  assert.equal((boardHTML.match(/class="session-piece-open" disabled/g) || []).length, 0, "All pieces open without a first-piece approval gate");
  const editorHTML = render(PostEditor, { project: { ...project, composition: { ...project.composition, aiReviewed: true } }, busy: false, generating: false, refinement: "", onRefinement: noop, onComposition: noop, onProject: noop, onGenerate: noop, onBack: noop, onSave: async () => true, onExport: async () => {}, onProjectDownload: noop, onBackgroundUpload: async () => {}, onNotice: noop, onError: noop });
  assert(editorHTML.includes("Editar fotografía")); assert(editorHTML.includes("Descargar PNG")); assert(!editorHTML.includes("apruebo el resultado")); assert(!editorHTML.includes("aprobá la prenda")); assert(!editorHTML.includes(master));
  const nodes = element => React.isValidElement(element) ? [element, ...React.Children.toArray(element.props.children).flatMap(nodes)] : [];
  const submitted = []; let canceled = 0;
  const changeProps = { value: "  Cambiar pose, expresión, fondo y encuadre  ", disabled: false, stage: "campaign", hasImage: true, onChange: noop, onSubmit: text => submitted.push(text), onCancel: () => canceled++ };
  const form = ChangeRequestForm(changeProps);
  form.props.onSubmit({ preventDefault: noop }); assert.deepEqual(submitted, ["Cambiar pose, expresión, fondo y encuadre"]);
  ChangeRequestForm({ ...changeProps, disabled: true }).props.onSubmit({ preventDefault: noop }); assert.equal(submitted.length, 1);
  nodes(form).find(node => node.type === "button" && node.props.children === "Cancelar").props.onClick(); assert.equal(canceled, 1); assert.equal(submitted.length, 1);
  let identityDraft = "", identityRegionClears = 0;
  const identityForm = ChangeRequestForm({ ...changeProps, presetName: "Ingrid", onChange: value => { identityDraft = value; }, onPresetCorrection: () => { identityRegionClears++; } });
  nodes(identityForm).find(node => node.type === "button" && node.props.children === "Corregir persona del preset").props.onClick();
  assert(identityDraft.includes("preset Ingrid")); assert(identityDraft.includes("Conservar exactamente la prenda")); assert(identityDraft.includes("pose, encuadre, fondo")); assert.equal(identityRegionClears, 1); assert.equal(submitted.length, 1, "The suggestion only stages a correction and never starts a paid generation");
  assert.equal(network, 0);
  console.log("Direct scene UI: four-step flow, original preset selection, new structured art directions, no fitting dialogs, composition approval and editing, large gallery, independent piece access, free-form adjustments, pending-task recovery, download without approval and hidden master prompts passed. Zero network calls; browser layout not certified.");
} catch (error) { console.error(error.message); process.exitCode = 1; }
