---
author: Noeli
branch: inicio-distill
status: done
merged: 2026-12-19
merged_by: Noeli
---
# Inicio: distill del audit 14/20

## Intent
Borrar lo que nadie usa en producción: `summarizeWork` (solo sus tests), el dato `greetingSummary` (ningún widget ni pestaña lo pide; su fetcher quedaba disponible pero sin consumidor).

## Scope
- Dentro: borrar `summarizeWork` y sus tipos, el fetcher y el tipo `greetingSummary`, y los tests de lo borrado.
- Fuera: `mergeWidgets`. El audit lo daba por muerto, pero `reorderInGroup` lo usa; se queda (el test del contrato lo fija).

## Checklist
- [x] T1 Contrato en rojo (2 de 3 fallan) → verde tras borrar.
- [x] T2 Controles.

## Evidence
- `npm test` 1769/0, tsc 0, build 0, sin `no-unused-vars` nuevos, `rsc risk` tier 1. Sin cambio de comportamiento: lo borrado no tenía llamadores (búsqueda en `src` y `app`).

## Next
Fusionado en main el 2026-12-19 (d412678).
