import type { ReactNode } from "react";

/** Barra fija con el resumen del paso y su única acción principal. */
export function StepBar({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return <footer className="step-bar"><div className="step-summary">{summary}</div><div className="step-actions">{children}</div></footer>;
}
