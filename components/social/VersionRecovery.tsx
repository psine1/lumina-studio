"use client";
import type { Project } from "@/lib/social/schema";
import { restorePreviousVersion } from "@/lib/social/incremental-edit";

export function VersionRecovery({ project, disabled, onChange }: { project: Project; disabled: boolean; onChange: (project: Project) => void }) {
  return <div className="version-recovery"><p>Los ajustes con una imagen existente parten de la versión que estás viendo. Pod�s pedir otra expresi�n, mirada, gesto o pose conservando la identidad y la prenda. Solo se pide el cambio indicado; no se repite el brief original. Usan Nano Banana Pro a 2K y consumen créditos.</p>{!!project.previousVersions?.length && <button type="button" disabled={disabled} onClick={() => onChange(restorePreviousVersion(project))}>Recuperar versión anterior · sin generar</button>}</div>;
}
