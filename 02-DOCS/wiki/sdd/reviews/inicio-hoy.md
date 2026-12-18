---
type: review
timestamp: 2026-12-18T20:15:00-06:00
feature: inicio-hoy
verdict: pass
---

# Revisión de cierre — Inicio «Hoy»

Rama `inicio-hoy` con `main` fusionado (`e6bbeb4`, solo docs de la sincronización automática; conflicto
en `progress/inicio-hoy.md` resuelto con la versión de la rama, que contenía todas las líneas de `main`).
Riesgo de la rama: **tier 1** (`rsc risk --base main`), un revisor, sin aprobación humana obligatoria.

## Ronda 1 — rama completa contra la spec
3 hallazgos (0 blocker, 2 should-fix, 1 nit). Sin comportamiento no pedido, sin Non-goals violados, sin
regresiones en `/tasks`, preferencias del panel ni modo degradado. Ruta de seguimiento: sesión, permiso
`crm` por middleware, alcance por organización, escrituras condicionales, zod.

| Ledger | Hallazgo | Resultado |
| --- | --- | --- |
| L29 | Tareas con solo fecha (medianoche UTC) salían un día antes en America/Cancun | fixed `96cfaa6` — día de calendario para tareas de solo fecha; consulta excluye el instante de mañana; filas de días futuros descartadas. Comprobado en BD local. |
| L30 | Citas de «Hoy» sin límite inferior | fixed `96cfaa6` — `startTime ≥ startOfDay` |
| L31 | Etiqueta heredada «Follow-ups vencidos» en la franja | parked — misma decisión que Q1 (renombrar etiquetas heredadas) |

## Ronda 2 — solo el arreglo
Pass. 5 de 6 mutantes muertos (el superviviente, milisegundos, es irrelevante). Hueco de tests al este
de UTC cerrado con un caso Europe/Madrid.

## Controles tras la fusión y los arreglos
tests 1558/0 · tsc 0 · eslint 744 = base (0 nuevos) · build ✅.
Verificación de la rama: [inicio-hoy-2026-12-18](../verifications/inicio-hoy-2026-12-18.md).

## Abierto para la dueña
- Q1 / L31: renombrar etiquetas heredadas de cifras («Activas», «En progreso», «Follow-ups vencidos»…).
- Q2: actualizar la línea base de eslint de la constitución (572 → medido 621 errores).
- Pendiente fuera de esta rama: `sidebar/summary` y la pantalla de Tareas derivan el día de las tareas de
  solo fecha igual que antes (mismo desfase en Cancún).
