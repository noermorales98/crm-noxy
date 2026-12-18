---
author: Noeli
branch: main
status: done
---

# Sidebar: elegir un modo abre su primera pantalla

## Intent
La dueña: al hacer clic en el selector para cambiar de modo, quiere ir a la primera ruta de ese modo. Revierte la decisión F15/F16 de la segunda crítica («elegir un modo no navega»).

## Scope
- `pickMode` (Sidebar.tsx): cambia el modo y navega a `modeHome` (Trabajo → /, Ventas → /pipeline, Correo → /emails, Biblioteca → /kb, Contenido → /contenido).
- Si ya estás en una pantalla de ese modo, solo vuelve a su lista: no te saca de donde estás.
- ⌥1…⌥5 hacen lo mismo que el clic.
- Teclado: activación manual. Las flechas solo mueven el foco; Intro o Espacio abren el modo (si no, cada flecha cambiaría de página).
- Ventana de atajos y DESIGN.md actualizados; el test de contrato ahora exige la navegación.

## Checklist
- [x] `npm test` 1464 pass, `tsc` 0 errores, ESLint limpio en Sidebar y ShortcutsDialog.
- [x] Navegador: desde Calendario, Ventas → /pipeline; otra vez Ventas → se queda en /pipeline; Correo → /emails; Biblioteca → /kb; Trabajo → /; Contenido → /contenido.
- [x] Flecha ← en el selector: el foco pasa a Biblioteca y la página no cambia.
