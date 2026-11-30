"use client";

import { Check, Download, Layers3, Plus, Shirt, Sparkles, Trash2, UserRound } from "lucide-react";
import { campaignWorkflow } from "@/lib/social/workflow";
import type { Campaign } from "@/lib/social/campaigns";
import { mediaUrl } from "@/lib/social/composition";

type Props = {
  campaigns: Campaign[];
  ready: boolean;
  busy: boolean;
  activeId?: string;
  onOpen: (campaign: Campaign) => void;
  onCreate: () => void;
  onDelete: (campaign: Campaign) => void;
};

export function CampaignLibrary({ campaigns, ready, busy, activeId, onOpen, onCreate, onDelete }: Props) {
  const current = campaigns.find(campaign => campaign.id === activeId);
  const next = current ? campaignWorkflow(current.projects) : null;
  return <section className="campaign-library" aria-label="Mis campañas">
    <div className="social-section-heading">
      <div><span className="eyebrow">TU ESTUDIO</span><h2>Mis campañas</h2><p className="social-muted">Creá una campaña o retomá la que dejaste en curso.</p></div>
      {campaigns.length > 0 && <button className="social-primary" disabled={!ready || busy} onClick={onCreate}><Plus size={15} />Crear campaña</button>}
    </div>
    {ready && current && next && <section className="resume-campaign"><div><span className="eyebrow">CONTINUAR DONDE QUEDASTE</span><h3>{current.name}</h3><p>{next.title}</p><span>{next.approved} de {next.total} imágenes creadas</span></div><button type="button" className="social-primary" disabled={busy} onClick={() => onOpen(current)}>{next.kind === "download" ? "Ver y descargar campaña" : "Retomar campaña"}</button>{busy && <small>Hay una operación en curso. Podés ver su estado desde Continuar.</small>}</section>}
    {!ready ? <div className="social-empty" role="status">Cargando tus campañas…</div> : campaigns.length === 0 ? <section className="campaign-welcome"><span className="eyebrow">DE TUS PRENDAS A UNA CAMPAÑA</span><h2>Tus prendas.<br />Tu preset. Tu dirección de arte.</h2><p>Elegí la ropa, el preset y una dirección de arte. Generá las composiciones directamente y ajustá lo que necesites.</p><div className="welcome-steps">{[{ icon: Shirt, title: "Elegí las prendas", text: "Seleccioná productos de tu catálogo de Shopify." }, { icon: UserRound, title: "Definí la persona", text: "Elegí quién las viste o mostrá solo el producto." }, { icon: Sparkles, title: "Elegí el estilo", text: "Elegí un estilo o creá una dirección de arte nueva." }, { icon: Check, title: "Generá y descargá", text: "Creá las imágenes, ajustalas y descargá la campaña." }].map(({ icon: Icon, title, text }) => <div key={title}><Icon size={23} /><strong>{title}</strong><p>{text}</p></div>)}</div><button type="button" className="social-primary" disabled={busy} onClick={onCreate}><Plus size={17} />Crear mi primera campaña</button><span className="welcome-cost">Preparar la campaña es gratis. Las generaciones de imágenes usan créditos.</span></section> : <div className="campaign-library-grid">
      {campaigns.map(campaign => {
        const guide = campaignWorkflow(campaign.projects);
        const previewPieces = [...campaign.projects].sort((a, b) => Number(!!b.composition.generatedImage) - Number(!!a.composition.generatedImage)).slice(0, 3);
        return <article className="campaign-library-card" key={campaign.id}>
          <button className="campaign-library-open" disabled={busy} onClick={() => onOpen(campaign)} aria-label={`Abrir campaña ${campaign.name}`}>
            <div className={`campaign-library-cover cover-count-${previewPieces.length}`}>
              <div className="campaign-library-mosaic">{previewPieces.map(piece => <img key={piece.id} loading="lazy" src={piece.composition.generatedImage || mediaUrl(piece.composition.productImage)} alt={piece.product.title} />)}</div>
              <span className="campaign-library-piece-count"><Layers3 size={13} aria-hidden="true" />{campaign.projects.length} piezas</span>
              {campaign.id === activeId && <span className="campaign-library-active"><i />En curso</span>}
            </div>
            <div className="campaign-library-info">
              <span className="eyebrow">{campaign.projects[0].brand.name}{campaign.id === activeId ? " · EN CURSO" : ""}</span>
              <h3>{campaign.name}</h3>
              <p>{campaign.projects.length} piezas · {guide.approved} creadas</p>
              <span className="campaign-library-status">{guide.title}</span>
              {campaign.directionName && <span className="campaign-library-direction">Dirección de arte: {campaign.directionName}</span>}
              <div className="campaign-library-footer"><time dateTime={campaign.updatedAt}>{new Date(campaign.updatedAt).toLocaleDateString("es-AR")}</time><span>{guide.kind === "download" ? <><Download size={14} />Lista para descargar</> : "Abrir campaña"}</span></div>
            </div>
          </button>
          <div className="campaign-library-actions"><button type="button" className="campaign-delete" disabled={busy} onClick={() => onDelete(campaign)} aria-label={`Eliminar campaña ${campaign.name}`}><Trash2 size={14} />Eliminar campaña</button></div>
        </article>;
      })}
    </div>}
  </section>;
}
