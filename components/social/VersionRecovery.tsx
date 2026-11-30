"use client";
import type { Project } from "@/lib/social/schema";
import { restorePreviousVersion } from "@/lib/social/incremental-edit";

export function VersionRecovery({ project, disabled, onChange }: { project: Project; disabled: boolean; onChange: (project: Project) => void }) {
  if (!project.previousVersions?.length) return null;
  return <div className="version-recovery"><p>La versión anterior sigue disponible.</p>{!!project.previousVersions?.length && <button type="button" disabled={disabled} onClick={() => onChange(restorePreviousVersion(project))}>Recuperar versión anterior · sin generar</button>}</div>;
}
