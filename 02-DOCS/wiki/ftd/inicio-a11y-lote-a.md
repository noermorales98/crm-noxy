---
author: Noeli
branch: main
status: in-progress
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
- [ ] Tests rojos (mensajes de arrastre por aserción; contrato de fuentes para diálogo, inert y enlace de salto).
- [ ] #3 mensajes en español, verde.
- [ ] #1 diálogo, #2 inert, #4 enlace de salto, verde.
- [ ] `rsc risk`, revisor fresco, tests, tsc, build.
- [ ] Teclado real en el navegador: Tab desde cero llega al enlace de salto; panel con Escape y foco; Tab en modo edición no recorre las vistas previas; anuncio en español al arrastrar con teclado.

## Evidence
(pendiente)

## Next
Escribir los tests rojos.
