"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
};

/** One focused task, with a visible title, a scrollable body and keyboard dismissal. */
export function StudioDialog({ open, onOpenChange, title, description, children, footer, wide }: Props) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    {open && <DialogContent className={`studio-dialog ${wide ? "studio-dialog-wide" : ""}`} showCloseButton={false}>
      <header className="studio-dialog-header">
        <div><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></div>
        <button type="button" className="studio-dialog-close" aria-label={`Cerrar ${title.toLowerCase()}`} onClick={() => onOpenChange(false)}><X size={20} /></button>
      </header>
      <div className="studio-dialog-body">{children}</div>
      {footer && <footer className="studio-dialog-footer">{footer}</footer>}
    </DialogContent>}
  </Dialog>;
}
