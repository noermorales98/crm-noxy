---
author: Noeli
branch: main
status: done
---
# Inicio · accesibilidad, Lote A del audit (#1–#4)

## Intent
El audit (13/20) marcó cuatro fallos de teclado y lector de pantalla en Inicio que se pueden arreglar sin tocar el diseño.

## Scope
Dentro:
- **#1** `WidgetPicker.tsx`: panel «Agregar al dashboard» como diálogo modal (`role="dialog"`, `aria-modal`, nombre accesible, Escape cierra, el foco entra y vuelve al abrirlo, Tab no sale). Se reutiliza `useDialog` de `ui`.
- **#2** `DashboardGrid.tsx` (y la vista previa del picker): los widgets de vista previa pasan a `inert`, así no suman paradas de Tab ni se leen como contenido real. «Mover» y «Quitar» siguen funcionando.
- **#3** `DashboardGrid.tsx`: instrucciones de arrastre y anuncios (coger, mover, soltar, cancelar) en español, con la lógica en un módulo puro y probado (`src/lib/dashboard-drag-messages.ts`).
- **#4** `DashboardShell.tsx`: enlace «Saltar al contenido» como primera parada de Tab, con destino común en el contenedor de la pantalla. Afecta a todas las pantallas del CRM, no solo a Inicio.

Fuera: el resto de lotes (pestañas, «Ver todo», rendimiento, monedas, colores, móvil); rediseño visual.

## Checklist
- [x] Tests rojos (mensajes de arrastre por aserción; contrato de fuentes para diálogo, inert y enlace de salto).
- [x] #3 mensajes en español, verde.
- [x] #1 diálogo, #2 inert, #4 enlace de salto, verde.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Teclado real en el navegador: Tab desde cero llega al enlace de salto; panel con Escape y foco; Tab en modo edición no recorre las vistas previas; anuncio en español al arrastrar con teclado.

## Evidence
- Rojo: 8 tests de mensajes + 4 de contrato (12/12 fallan por aserción; el módulo de mensajes arrancó como stub). Verde: 12/12. Tras el revisor: contrato 5/5 (nuevo test del botón montado y regex endurecidas).
- `npm test`: 1583 pass / 0 fail antes del arreglo de F1; se repitió el contrato tras él. `tsc --noEmit`: 0. `npm run build`: exit 0 (dos veces, la segunda tras el arreglo de F1).
- `rsc risk`: tier 1 (DashboardShell es el marco de todo el CRM). Revisor fresco, ronda 1: F1 (should-fix: el foco no volvía al cerrar el panel porque el botón que lo abre se desmontaba) → corregido manteniendo el botón montado, verificado con teclado → fixed (L295). F2 (nit: contrato demasiado laxo) → endurecido → fixed (L296). F3–F6 comprobaciones sin defecto → false (L297–L300). No hubo segunda revisión: el arreglo fue un cambio de una línea más test, comprobado en el navegador.
- Teclado real en el navegador (build de producción en :3001, BD local):
  - #4 Tab desde cero → primera parada «Saltar al contenido» (164×38 px, visible); Intro → foco en `#contenido-principal`; siguiente Tab → primera fila de «Hoy», sin pasar por la barra lateral.
  - #1 Personalizar abre el panel: `role=dialog`, `aria-modal`, nombre «Agregar al dashboard», foco en el buscador. Mayús+Tab desde el primer control salta al último (trampa). Escape cierra, sigue en modo edición y el foco vuelve a «Listo»; abierto desde «Agregar widgets o pestañas», Escape devuelve el foco a ese botón (no a body).
  - #2 En edición: 20 enfocables de vistas previas ahora dentro de `[inert]`; paradas reales 23 (Listo, 3 filas de «Hoy», 9×Mover, 9×Quitar, Agregar). «Mover» y «Quitar» no son inert.
  - #3 Instrucciones en español en cada tirador (`aria-describedby`). Anuncios al levantar/mover/cancelar en español; ninguno en inglés.
  - Sin PATCH a dashboard-preferences; sin errores de servidor.
- Seguridad: sin cambios de entrada, permisos ni secretos; no aplica.

## Next
Hecho. Siguiente de la lista: Lote B (controles), ver `02-DOCS/wiki/pendientes-inicio.md`.
