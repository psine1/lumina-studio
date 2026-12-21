"use client";
import type { FlowStep } from "@/lib/social/workflow";

const steps = [{ id: "garments", title: "Prendas" }, { id: "person", title: "Persona" }, { id: "direction", title: "Dirección" }, { id: "results", title: "Resultados" }] as const;
export type SetupStep = "garments" | "person" | "direction";

/** Crear, revisar, editar y descargar ocurren en Resultados. `onStep` permite volver a un paso ya completado. */
export function FlowProgress({ current, onStep }: { current: FlowStep; withFitting?: boolean; onStep?: (step: SetupStep) => void }) {
  const position = steps.findIndex(step => step.id === current), index = position < 0 ? steps.length - 1 : position;
  return <nav className="flow-progress" aria-label="Pasos de la campaña">
    <span className="sr-only">Paso {index + 1} de {steps.length}</span>
    <ol>{steps.map((step, i) => {
      const content = <><span className="flow-marker" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>{step.title}</>;
      return <li key={step.id} className={i === index ? "current" : i < index ? "complete" : ""} aria-current={i === index ? "step" : undefined}>
        {onStep && i < index && step.id !== "results" ? <button type="button" onClick={() => onStep(step.id)}>{content}</button> : <span>{content}</span>}
      </li>;
    })}</ol>
  </nav>;
}
