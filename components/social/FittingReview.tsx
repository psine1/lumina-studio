"use client";
import { useState } from "react";
import type { Project } from "@/lib/social/schema";
import { hasApprovedFitting } from "@/lib/social/strict-transfer";
import { mediaUrl } from "@/lib/social/composition";

export function FittingReview({ project, disabled, onChange }: { project: Project; disabled: boolean; onChange: (project: Project) => void }) {
  const [checks, setChecks] = useState([false, false, false]);
  if (!project.generationSettings.modelPresetId) return null;
  const settings = project.generationSettings;
  const approved = hasApprovedFitting(settings, project.product.id);
  const candidate = project.generation?.stage === "fitting" && project.generation.status === "completed" && !!project.composition.generatedImage;
  return <section className="fitting-review" aria-label="Control de identidad y vestuario">
    <h3>{approved ? "Vestuario validado 路 escena de campa帽a" : "Paso 1 路 validar persona y prenda"}</h3>
    <p>{approved ? "La pr贸xima generaci贸n usar谩 esta prueba aprobada como base. Pod閟 pedir otra expresi髇, mirada o pose. La identidad, las proporciones del cuerpo y el dise駉 de la prenda se conservan." : "Primero generamos una prueba con fondo neutro, sin referencias de arte. Revis谩 el resultado antes de crear la escena de campa帽a."}</p>
    <div className="fitting-sources"><figure><img src={settings.targetModelImage!} alt="Rostro del preset seleccionado" /><figcaption>Persona: {settings.modelDescription}</figcaption></figure><figure><img src={settings.modelViews.at(-1) || settings.targetModelImage!} alt="Cuerpo del preset seleccionado" /><figcaption>Cuerpo del preset</figcaption></figure><figure><img src={mediaUrl(project.composition.productImage)} alt={`Prenda original: ${project.product.title}`} /><figcaption>Prenda de Shopify</figcaption></figure>{approved && <figure><img src={settings.approvedFitting!.image} alt="Prueba de vestuario aprobada" /><figcaption>Base aprobada para la escena</figcaption></figure>}</div>
    {candidate && <><p>Si alg煤n punto falla, regener谩 la prueba con una correcci贸n. Marcar estas casillas confirma tu revisi贸n visual.</p>{["El rostro corresponde al personaje seleccionado.", "El cuerpo y sus proporciones corresponden al preset.", "La prenda conserva corte, largos, color, material y detalles de Shopify."].map((label, index) => <label className="fitting-check" key={label}><input type="checkbox" disabled={disabled} checked={checks[index]} onChange={event => setChecks(current => current.map((value, i) => i === index ? event.target.checked : value))} />{label}</label>)}<button type="button" disabled={disabled || !checks.every(Boolean)} onClick={() => onChange({ ...project, generationSettings: { ...settings, approvedFitting: { image: project.composition.generatedImage!, productId: project.product.id, presetId: settings.modelPresetId! } }, generation: undefined, composition: { ...project.composition, generatedImage: null, aiReviewed: false }, updatedAt: new Date().toISOString() })}>Validar vestuario y preparar escena 路 sin generar</button></>}
    {approved && <button type="button" disabled={disabled} onClick={() => onChange({ ...project, generationSettings: { ...settings, approvedFitting: null }, generation: undefined, composition: { ...project.composition, generatedImage: null, aiReviewed: false }, updatedAt: new Date().toISOString() })}>Volver a probar persona y prenda</button>}
    <p>Prueba y escena son generaciones separadas con Nano Banana Pro a 2K. Cada una consume cr茅ditos; ninguna se inicia autom谩ticamente. El resultado requiere revisi贸n visual.</p>
  </section>;
}
