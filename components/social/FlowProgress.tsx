"use client";
import { Check } from "lucide-react";
import type { FlowStep } from "@/lib/social/workflow";
const steps = [
  { id: "garments", title: "Prendas", description: "Elegí los productos de Shopify" },
  { id: "person", title: "Preset", description: "Elegí rostro y cuerpo" },
  { id: "direction", title: "Dirección de arte", description: "Elegí o creá el estilo" },
  { id: "scene", title: "Composición", description: "Revisá, ajustá y aprobá tu imagen" },
  { id: "delivery", title: "Edición y descarga", description: "Sumá texto, logo y descargá" },
];
export function FlowProgress({ current }: { current: FlowStep; withFitting?: boolean }) {
  const normalized = current === "fitting" ? "scene" : current, index = Math.max(0, steps.findIndex(step => step.id === normalized));
  return <nav className="flow-progress" aria-label="Pasos de la campaña"><div className="flow-progress-label"><strong>Paso {index + 1} de {steps.length}</strong><span>{steps[index].description}</span></div><ol>{steps.map((step, i) => <li key={step.id} className={i === index ? "current" : i < index ? "complete" : ""} aria-current={i === index ? "step" : undefined}><span className="flow-progress-marker" aria-hidden="true">{i < index ? <Check size={15} /> : i + 1}</span><span><strong>{step.title}</strong><small>{step.description}</small></span></li>)}</ol></nav>;
}
