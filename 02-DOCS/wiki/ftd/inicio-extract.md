---
author: Noeli
branch: inicio-extract
status: in-progress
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
- [ ] T4 Controles, revisor, navegador.

## Evidence
- `npm test` 1767/0, tsc 0, build 0, eslint sin errores nuevos (`any` de `dashboardTabs.tsx` preexistente).

## Next
Revisor y navegador.
