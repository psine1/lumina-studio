"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";

export type Section = "campaigns" | "image" | "edit" | "video" | "history" | "brand";
const sections = [
  { id: "campaigns", label: "Campañas", href: "/" },
  { id: "image", label: "Imagen", href: "/image" },
  { id: "edit", label: "Editar", href: "/edit" },
  { id: "video", label: "Video", href: "/video" },
  { id: "history", label: "Historial", href: "/history" },
] as const;

/** Campañas y Marca viven en la misma pantalla: `onSection` cambia de vista sin perder la campaña en curso. */
export function AppNav({ current, onSection }: { current: Section; onSection?: (section: "campaigns" | "brand") => void }) {
  const [open, setOpen] = useState(false);
  const item = (id: Section, label: string, href: string, className = "nav-item") => {
    const active = current === id ? "page" as const : undefined;
    if (onSection && (id === "campaigns" || id === "brand")) return <button key={id + className} type="button" className={className} aria-current={active} onClick={() => { setOpen(false); onSection(id); }}>{label}</button>;
    return <Link key={id + className} href={href} className={className} aria-current={active} onClick={() => setOpen(false)}>{label}</Link>;
  };
  return <nav className="app-nav" aria-label="Secciones" data-open={open} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    {onSection
      ? <button type="button" className="nav-item app-brand" onClick={() => { setOpen(false); onSection("campaigns"); }}>Lumina</button>
      : <Link href="/" className="app-brand">Lumina</Link>}
    <div className="app-links" id="app-links">{sections.map(section => item(section.id, section.label, section.href))}{item("brand", "Marca", "/?vista=marca", "nav-item only-mobile")}</div>
    {item("brand", "Marca", "/?vista=marca")}
    <button type="button" className="icon-btn nav-burger" aria-label={open ? "Cerrar menú" : "Abrir menú"} aria-expanded={open} aria-controls="app-links" onClick={() => setOpen(value => !value)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
  </nav>;
}
