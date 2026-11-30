"use client";
import type { ReactNode } from "react";
import type { GenerationSettings, Product } from "@/lib/social/schema";
import { ModelPresets } from "./ModelPresets";
import { GarmentReferences } from "./GarmentReferences";
type Props = { compact?: boolean; children?: ReactNode; settings: GenerationSettings; product: Product; image: string; disabled?: boolean; onChange: (settings: GenerationSettings) => void; onError: (message: string) => void };
export function GenerationModeControls({ compact, children, settings, product, image, disabled, onChange, onError }: Props) {
  return <section className="generation-mode-controls"><ModelPresets compact={compact} settings={settings} disabled={disabled} onChange={onChange} onError={onError} /><GarmentReferences product={product} image={image} settings={settings} disabled={disabled} onChange={onChange} />{children}</section>;
}
