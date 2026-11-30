import { Sparkles } from "lucide-react";

export function ImageGenerationLoading({ phase = "generation" }: { phase?: "generation" | "download" } = {}) {
  const downloading = phase === "download";
  return <div className="image-generation-loading" role="status" aria-live="polite">
    <div className="image-generation-art" aria-hidden="true">
      <div className="image-generation-frame"><Sparkles size={28} strokeWidth={1.2} /></div>
      <span className="image-generation-orbit" />
    </div>
    <span className="image-generation-kicker">{downloading ? "IMAGEN CREADA" : "TU CAMPAÑA TOMA FORMA"}</span>
    <strong>{downloading ? "Descargando tu imagen" : "Creando tu imagen"}</strong>
    <p>{downloading ? <>La composición ya está lista.<br />Estamos recuperando el archivo de Magnific.</> : <>Estamos trabajando en tu dirección de arte.<br />El resultado aparecerá acá cuando esté listo.</>}</p>
    <div className="image-generation-track" aria-hidden="true"><span /></div>
    <small>{downloading ? "No se crea otra imagen" : "Puede tardar unos minutos"}</small>
  </div>;
}
