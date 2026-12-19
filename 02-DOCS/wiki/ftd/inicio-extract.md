---
author: Noeli
branch: inicio-extract
status: done
merged: 2026-12-19
merged_by: Noeli
---
# Inicio: extract del audit 14/20 (P2-6)

## Intent
Lo repetido a mano en Inicio vive en la librería de UI: etiquetas de estado de las pestañas (`Badge` propio en mayúsculas y mono), botones de icono de la edición y capa de los diálogos.

## Scope
- Dentro: `Chip` con tonos `warn` e `info`; `iconButtonClass` (variantes outlined, plain y ghost; tono danger) y `dialogLayerClass` en `ui`; usarlos en `DashboardGridEdit`, `DashboardTabsEdit`, `DetailDialog`, `WidgetPicker`, `dashboardTabs`.
- Fuera: un componente `<IconButton>` (los contratos existentes leen los `<button aria-label=…>` como texto; un componente los rompería sin ganar nada ahora); `Block.tsx` `text-[15px]`; otros botones de icono del repo.

## Checklist
- [x] T1 `Badge` → `Chip` (rojo → verde).
- [x] T2 `iconButtonClass` con test unitario y contrato de uso (rojo → verde).
- [x] T3 `dialogLayerClass` compartido; los contratos de capas leen del helper.
- [x] T4 Controles, revisor, navegador.

## Evidence
- `npm test` 1767/0, tsc 0, build 0, eslint sin errores nuevos (`any` de `dashboardTabs.tsx` preexistente). `rsc risk` tier 1.
- Revisor: 0 blockers, 0 should-fix, 4 nits. Quedan sin tocar: `hover:border-danger/40` es clase inerte en la variante ghost; `shrink-0` ahora también en Subir/Bajar (sin efecto, tamaño fijo); `sentenceCase` solo actúa con estados desconocidos; `VENCIDO` y `CANCELADO` siguen en tono neutral, igual que antes.
- Navegador (375 px, servidor del worktree): con 4 pestañas añadidas, las etiquetas se pintan como `Chip` («Activo»; clase `inline-flex h-6 … rounded-full`, 24 px), sin `font-mono`; la tabla desplaza dentro de su tarjeta y el cuerpo de la página no desborda (456 de 461 px).
- NO verificado: los tonos `warn` (Pendiente en citas/tareas) e `info` (Cita) a la vista con datos reales; los botones de edición se comprobaron en el lote harden (44×44), no se compararon píxel a píxel con los de antes; modo oscuro.

## Next
Fusionado en main el 2026-12-19 (04553b4).
