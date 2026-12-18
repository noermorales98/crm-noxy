---
author: Noeli
branch: main
status: in-progress
---
# Inicio · controles, Lote B del audit (#14, #16, #17)

## Intent
Tres fallos de semántica y de texto en Inicio: las pestañas de la tabla no se anuncian como pestañas, tres enlaces «Ver todo» suenan igual y los estados de pago salen como código (RECIBIDO, PENDIENTE).

## Scope
Dentro:
- **#14** `DashboardWidgets.tsx` (pestañas de la tabla): patrón de pestañas WAI-ARIA (`tablist`, `tab` con `aria-selected` y `aria-controls`, `tabpanel`), una sola parada de Tab y flechas, Inicio y Fin para moverse. La lógica de teclado va en una función pura probada (`src/lib/tab-keys.ts`). El modo edición (arrastrar pestañas) no cambia.
- **#16** `Block.tsx` / `WidgetCard.tsx` y el «Ver todo» de las pestañas: el enlace mantiene su texto visible y suma el nombre del widget solo para lectores de pantalla («Ver todo de Tareas pendientes»).
- **#17** `dashboardWidgets.tsx` y `dashboardTabs.tsx`: los estados de pago y de campaña se muestran como «Recibido», «Pendiente», «Borrador»… con una función pura probada (`src/lib/status-labels.ts`). Se arregla la clase entera: el mismo defecto está en los estados de campaña (DRAFT, SENDING, COMPLETED) y en el detalle de pagos, que marcaba como «Pendiente» cualquier pago no recibido, también los cancelados.

Fuera: el resto de lotes; rediseño visual; el badge «ACTIVO» (ya no existe).

## Checklist
- [ ] Tests rojos (teclas de pestañas, etiquetas de estado, contrato de fuentes).
- [ ] Funciones puras en verde.
- [ ] #14, #16, #17 cableados; contrato en verde.
- [ ] `rsc risk`, revisor fresco, tests, tsc, build.
- [ ] Navegador: nombres accesibles de «Ver todo»; pestañas con flechas y una sola parada de Tab; estados en español.

## Evidence
(pendiente)

## Next
Escribir los tests rojos.
