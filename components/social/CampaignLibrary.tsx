"use client";

import { ArrowRight, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { campaignWorkflow } from "@/lib/social/workflow";
import type { Campaign } from "@/lib/social/campaigns";
import { mediaUrl } from "@/lib/social/composition";

type Props = {
  campaigns: Campaign[];
  ready: boolean;
  busy: boolean;
  activeId?: string;
  /** Trabajo que se puede retomar: una generación en curso o una campaña a medio preparar. */
  pending?: { title: string; detail: string; action: string; working: boolean } | null;
  onResume: () => void;
  onOpen: (campaign: Campaign) => void;
  onCreate: () => void;
  onDelete: (campaign: Campaign) => void;
};

const steps = [
  ["Prendas", "Elegís los productos de tu tienda."],
  ["Persona", "Elegís quién las viste, o mostrás solo la prenda."],
  ["Dirección", "Elegís el estilo: luz, pose y lugar."],
  ["Resultados", "Ajustás las imágenes y las descargás."],
];

export function CampaignLibrary({ campaigns, ready, busy, activeId, pending, onResume, onOpen, onCreate, onDelete }: Props) {
  return <section className="campaign-library" aria-label="Tus campañas">
    {pending && <div className="resume-campaign"><div><strong>{pending.working && <LoaderCircle size={16} className="spin" aria-hidden="true" />}{pending.title}</strong><span>{pending.detail}</span></div><button type="button" className="btn" onClick={onResume}>{pending.action}<ArrowRight size={15} /></button></div>}
    {!ready ? <div className="empty" role="status"><p>Abriendo tus campañas…</p></div> : !campaigns.length ? <section className="campaign-welcome">
      <ol>{steps.map(([title, text]) => <li key={title}><strong>{title}</strong><p>{text}</p></li>)}</ol>
      <button type="button" className="social-primary" disabled={busy} onClick={onCreate}><Plus size={16} />Crear mi primera campaña</button>
      <p>Prepararla es gratis. Solo las imágenes usan créditos.</p>
    </section> : <div className="campaign-grid">{campaigns.map(campaign => {
      const guide = campaignWorkflow(campaign.projects);
      const pieces = [...campaign.projects].sort((a, b) => Number(!!b.composition.generatedImage) - Number(!!a.composition.generatedImage)).slice(0, 3);
      const total = campaign.projects.length;
      return <article key={campaign.id} data-active={campaign.id === activeId}>
        <button type="button" className="campaign-open" disabled={busy} onClick={() => onOpen(campaign)} aria-label={`Abrir campaña ${campaign.name}`}>
          <span className={`campaign-cover count-${pieces.length}`}>{pieces.map(piece => <img key={piece.id} loading="lazy" src={piece.composition.generatedImage || mediaUrl(piece.composition.productImage)} alt="" />)}</span>
          <strong>{campaign.name}</strong>
          <small>{guide.approved === total ? `${total} ${total === 1 ? "imagen lista" : "imágenes listas"}` : `${guide.approved} de ${total} imágenes`} · <time dateTime={campaign.updatedAt}>{new Date(campaign.updatedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}</time></small>
        </button>
        <button type="button" className="icon-btn card-delete" disabled={busy} onClick={() => onDelete(campaign)} aria-label={`Eliminar campaña ${campaign.name}`} title="Eliminar"><Trash2 size={15} /></button>
      </article>;
    })}</div>}
  </section>;
}
