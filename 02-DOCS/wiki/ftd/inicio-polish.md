---
author: Noeli
branch: inicio-polish
status: done
merged: 2026-12-19
merged_by: Noeli
---
# Inicio: polish del audit 14/20 (P3)

## Intent
Cinco detalles medidos, sin cambiar el diseño: doble indicador de foco en las cifras con enlace, dos paradas de Tab por fila de «Hoy», `transition-all` en pestañas, títulos de bloque cortados con texto ampliado (y `text-[15px]`), render extra por `useEffect`+`setData`.

## Scope
- Dentro: `StatStrip`, `globals.css` (regla `[data-focus-on-parent]`), `TodayStrip`, `DashboardWidgets`, `Block`, `DashboardCustomizer`.
- Fuera: `memo` de los `render(data)` (sin medida que lo justifique).

## Checklist
- [x] T1 Contrato `inicio-polish-contract.test.ts`: 5 en rojo → 5 en verde.
- [x] T2 Controles.
- [x] T3 Revisor: 1 should-fix (colores forzados: `outline` transparente en vez de `none`, aplicado) y 2 nits (`aria-hidden` quitado; altura del título aceptada).

## Evidence
- `npm test` 1774/0, tsc 0, build 0, eslint sin errores nuevos, `rsc risk` tier 1.
- NO verificado en navegador: el foco único en una cifra con enlace, el título envuelto al 200 % y la ausencia del render extra (solo contrato de código y build).

## Next
Fusionado en main el 2026-12-19 (792dd7a).
