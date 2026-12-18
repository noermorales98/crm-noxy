---
type: verification
timestamp: 2026-12-18T19:45:00-06:00
feature: inicio-hoy
task: T010
verdict: pass
---

# Verificación — Inicio «Hoy» (T010)

Rama `inicio-hoy`, worktree `.worktrees/inicio-hoy`. App en `http://localhost:3001` contra la BD local
`noxy_local` (copia de producción del 2026-12-18). Datos de prueba creados y borrados al terminar:
tareas `[QA local]` y un seguimiento temporal en el deal «MWold - Regreso a Google Workspace».

Veredicto: **pass**. Todos los controles del plan corrieron; ninguno queda «no ejecutado».

## Controles de cierre

| Control | Resultado |
| --- | --- |
| `npm test` | 1556 tests, 1556 pass, 0 fail |
| `npx tsc --noEmit` | 0 errores (línea base ≤ 52) |
| `npx eslint app src auth.ts auth.config.ts middleware.ts` | 744 problemas (621 errores). **Igual en el commit base `a056c8c`** (medido en un worktree temporal): la rama no añade ninguno. Archivos tocados con errores previos sin cambio: `app/tasks/page.tsx` 7 → 7, `src/lib/dashboardWidgets.tsx` 1 → 1. La línea base 572 de la constitución está desfasada (ver cola de decisiones, Q2). |
| `npm run build` | exit 0 |

## Capturas frente al boceto

- [escritorio 1440×900](inicio-hoy-2026-12-18/escritorio-1440x900.jpg) — saludo sin frase de estado; «Hoy» con
  tipo, título, cuándo y acción; franja de cifras dividida; widgets debajo. Mismo orden de zonas que el boceto.
- [foco en «Marcar hecho»](inicio-hoy-2026-12-18/escritorio-foco-marcar-hecho.png) — anillo de foco visible.
- [móvil 375×812](inicio-hoy-2026-12-18/movil-375x812.jpg) — mismas zonas en una columna; «Hoy» entero sin
  desplazar (de 150 a 464 px); objetivos de «Hoy» ≥ 44 px.

## Recorrido con teclado (AC12)

Tab desde el inicio de la página, 40 pulsaciones reales: barra lateral (15 paradas) → «Personalizar» →
las 5 filas de «Hoy» y, en las tareas, su «Marcar hecho» → las 6 cifras → widgets. Todas con foco visible.
«Hoy» llega antes que las cifras.

Con solo teclado (T006): «Marcar hecho» → foco a «Deshacer», BD `isCompleted=1`; «Deshacer» → la fila
vuelve con el foco en su «Marcar hecho», BD `isCompleted=0`; fallo de red simulado → «No se guardó», la
fila vuelve, foco a su «Marcar hecho».

## Seguimiento de deal (AC8, AC9)

Marcar hecho en «Hoy» → `Deal.followUpAt` = NULL y `ActivityLog` NOTA «Seguimiento hecho» creada; aviso
«Seguimiento hecho · Deshacer». Deshacer → `followUpAt` vuelve a la fecha exacta anterior y la nota se
borra; aviso «Deshecho».

## Modo edición (AC15, T009)

0 `PATCH /api/dashboard-preferences` al cargar Inicio y al entrar en «Personalizar». Grupos «Cifras» y
«Widgets»; reordenar con teclado dentro de un grupo → 1 PATCH; quitar → guardado; tras recargar se
conservan. Sin cifras: «Aún no tienes cifras: añádelas desde el panel».

## Critique

`/impeccable critique` de Inicio (re-run de un solo agente, marcado DEGRADED):
`.impeccable/critique/2026-12-18T19-00-00Z__app-page-tsx.md`. **27/40** (antes 22/40). F1, F2 y F3:
**fixed**. Quedan 0 P0, 0 P1, 14 P2 y 9 P3, para la tanda de `polish`/FTD. Los nuevos más claros:
F20 media fila vacía en la franja de cifras con 6 cifras; F21 exceso de rojo en «Hoy»; F22 columna de
acción sin alinear; F24 títulos muy truncados en móvil.

## Criterios de aceptación

| AC | Evidencia |
| --- | --- |
| AC1 orden y sin desplazar | tests `today.test.ts`; capturas 1440×900 y 375×812 |
| AC2 saludo sin frase de estado | capturas; critique F1 fixed |
| AC3 solo lo mío / AC4 permisos | tests `today-data.test.ts` (org, asignada, permiso content) |
| AC5 cinco filas y «Ver N más» | tests `today.test.ts` |
| AC6–AC7 tarea hecha / deshacer | navegador + BD (arriba) |
| AC8–AC9 seguimiento / deshacer | navegador + BD (arriba); tests `follow-up-complete.test.ts` |
| AC10 «Estás al día» | revisión T006 ronda 2 + código `TodayStrip.tsx` |
| AC11 fuente que falla | tests `today-data.test.ts` (allSettled) |
| AC12 teclado | recorrido arriba |
| AC13 cifras en un bloque | captura escritorio; critique F3 fixed |
| AC14 personalización conservada / AC15 sin cifras | modo edición arriba |

## Rollback

Revertir los commits de la rama (`git revert` de `54534eb..HEAD` en `inicio-hoy`) o no fusionarla. Sin
migraciones de esquema: la preferencia de widgets conserva su formato (array de ids).
