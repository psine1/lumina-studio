# Plan: UI Atelier dark

**Spec:** ../specs/2026-12-17-atelier-dark-ui-design.md

**Enfoque:** se conserva toda la lógica (estado, polling, IndexedDB, API). Cambian el marcado y los estilos. Las nueve hojas superpuestas de `components/social/` se reemplazan por hojas nuevas basadas en tokens.

1. **Base:** tokens, tipografías y piezas comunes en `app/globals.css` y `app/layout.tsx`.
2. **Navegación:** `components/AppNav.tsx`, usada por `StudioShell` y `SocialStudio`. `/` y `/social` abren Campañas; `/?vista=marca` abre Marca.
3. **Imagen, Editar, Video, Historial:** `StudioShell.tsx` + `components/studio/studio.css`.
4. **Campañas:** `SocialStudio.tsx`, biblioteca, pasos, catálogo, persona, dirección, galería + `components/social/campaigns.css`.
5. **Revisión y editor:** `ReviewWorkspace.tsx`, `PostEditor.tsx`, `LayersPanel.tsx` + `components/social/editor.css`.
6. **Verificación:** `verify-campaign-ui`, `verify-result-download`, `tsc`, lint, build y recorrido en navegador (escritorio y 375 px) con datos simulados.

**Casos a cuidar:** Shopify sin configurar, campaña con una generación pendiente, nombres largos, sin campañas, celular.
