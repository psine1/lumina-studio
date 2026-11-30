import catalog from "./model-catalog.json";

/** Transport originals only for this request. Session settings retain compact catalog paths. */
export async function collectModelAssets(paths: string[]): Promise<Record<string, string>> {
  const assets: Record<string, string> = {};
  await Promise.all([...new Set(paths.filter(path => path.startsWith("/model-presets/")))].map(async path => {
    const person = catalog.find(person => [person.faceDetail, person.face, person.body].includes(path) || person.training.some(asset => asset.path === path));
    if (!person) throw new Error("La referencia no pertenece a la biblioteca de modelos.");
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo cargar el original del preset. No se inició una generación.");
    const blob = await response.blob();
    if (blob.size > 12_000_000) throw new Error("El original del preset supera el tamaño admitido.");
    assets[path] = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(new Blob([blob], { type: "image/png" })); });
  }));
  return assets;
}
