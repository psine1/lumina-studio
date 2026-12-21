export function ImageGenerationLoading({ phase = "generation" }: { phase?: "generation" | "download" } = {}) {
  const downloading = phase === "download";
  return <div className="image-loading" role="status" aria-live="polite">
    <strong>{downloading ? "Descargando tu imagen" : "Creando tu imagen"}</strong>
    <p>{downloading ? "Ya está creada. Falta traer el archivo." : "Puede tardar unos minutos."}</p>
    <div className="progress-line" aria-hidden="true"><span /></div>
  </div>;
}
