---
author: Noeli
branch: main
status: done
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
- [x] Tests rojos (teclas de pestañas, etiquetas de estado, contrato de fuentes).
- [x] Funciones puras en verde.
- [x] #14, #16, #17 cableados; contrato en verde.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador: nombres accesibles de «Ver todo»; pestañas con flechas y una sola parada de Tab; estados en español.

## Evidence
- Rojo por aserción: 10 fallos (tab-keys, status-labels, contrato); tras el revisor, 2 fallos más por aserción con stub (Completada, citas). Verde: `npm test` 1597 pass / 0 fail; `tsc` 0; `npm run build` exit 0 con el código final.
- `rsc risk`: tier 1. Revisor fresco ronda 1: F1 (campaña «Enviada» vs «Completada» de /campaigns) fixed L301; F2 (ids globales, ahora `useId`) fixed L302; F3 VENCIDO derivado intentional L303; F4 punto naranja de CANCELADO fixed L304; F5 estado de cita crudo fixed L305 (`appointmentStatusLabel`); F6 contrato laxo fixed L306. Ronda 2 sobre el delta: sin hallazgos.
- Un test existente del proyecto (colores neutros como tokens) cazó mi `bg-gray-400`; usé `bg-text-secondary`.
- Navegador (build de producción :3001, BD local, tabla con 2 pestañas añadidas y quitadas después): `tablist` «Tablas del dashboard»; solo la pestaña activa con tabIndex 0; ArrowRight mueve selección y foco, vuelta al final, Home al principio; `aria-controls` y `aria-labelledby` enlazados con ids de `useId`; «Ver todo» con nombre accesible «Ver todo de Pagos Recientes», «… de Últimos contactos», etc., texto visible intacto.
- No verificado en pantalla: los textos de estado de pago y campaña (la BD local no tiene pagos); solo por tests unitarios y de contrato.
- Fuera de alcance, anotado: las tablas de la pestaña siguen siendo rejillas de `div`, sin semántica de tabla.

## Next
Hecho. Siguiente: Lote C (rendimiento), ver `02-DOCS/wiki/pendientes-inicio.md`.
