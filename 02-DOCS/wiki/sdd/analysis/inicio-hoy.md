---
type: analysis
title: Análisis — Inicio guía: franja «Hoy»
description: Lectura cruzada constitución ↔ spec ↔ plan ↔ tareas de inicio-hoy antes de implementar.
tags: [sdd, analysis, inicio]
timestamp: 2026-12-18T18:40:00Z
topic: sdd
slug: inicio-hoy
---

# Análisis — inicio-hoy

> [Spec](../specs/inicio-hoy.md) · [Plan](../plans/inicio-hoy.md) · [Constitución](../constitution.md) · Lectura en contexto fresco.

**GATE: PASS** (segunda lectura, 2026-12-18) — 0 CRITICAL · 0 HIGH. F1–F13 y F15–F18 resueltos; F14 (ruta del registro de decisiones en la constitución, LOW) y F19 (informativo) quedan abiertos a sabiendas. Hallazgos nuevos de la segunda lectura N1 (MEDIUM: «Hoy» no debe pasar por `withDbFallback`), N2–N5 (LOW) cerrados en el plan.

Primera lectura: **BLOCKED** — 1 CRITICAL · 1 HIGH · 9 MEDIUM · 8 LOW (tabla abajo).

## Hallazgos

| # | Sev. | Tipo | A | B | Conflicto | Fase |
|---|---|---|---|---|---|---|
| F1 | CRITICAL | Contradicción | Spec AC10 «puede ver Pipeline pero no editarlo» | Plan §0 sin separación ver/editar; Inicio exige `crm` | La precondición de AC10 no puede existir; `canComplete` siempre verdadero | specify/clarify |
| F2 | HIGH | Hecho/cobertura | Plan §3 «los 12 KPI» | `dashboardWidgets.tsx`: 22 `KpiWidget` | 10 KPI seguirían como tarjetas sueltas; rompe AC14/AC15 | plan |
| F3 | MEDIUM | GAP | Spec «etiqueta completa» | `StatStrip` `truncate`; T008 | Ninguna tarea quita el recorte | tasks |
| F4 | MEDIUM | Ambigüedad | Spec AC6 `role="status"` + Deshacer con teclado | Plan: toast sileo (`aria-live`) + región aparte condicional | Qué elemento cumple AC6; T010 no recorre Deshacer | plan/tasks |
| F5 | MEDIUM | GAP | Spec: título completo para lectores de pantalla | — | Sin contrato ni done-check | tasks |
| F6 | MEDIUM | Constitución 12/20 | Errores con `jsonFromUnknownError`, validar con zod | T004 | La ruta nueva no lo exige; undo confía en la fecha del cliente | tasks |
| F7 | MEDIUM | GAP | Spec citas «que no han terminado» | Plan `endTime ≥ now` | No excluye `CANCELLED` | plan |
| F8 | MEDIUM | Ambigüedad | Spec sin BD: «Hoy no inventa datos» | `allSettled` + `withDbFallback` | O no se detecta la caída o se sirven filas de hasta 1 h con acción activa | plan/tasks |
| F9 | MEDIUM | GAP | Spec: sin cifras, lo dice «Personalizar» | T009 | No cubierto | tasks |
| F10 | MEDIUM | Ambigüedad | AC1 orden por antigüedad | `sortAt` mezcla día UTC y hora local | Normalizar por día en la zona; definir «tarea vencida» | plan |
| F11 | MEDIUM | Constitución 7–9 | tsc ≤52, eslint ≤572 (comando propio), `npm run build` | Done-checks «tsc limpio», `npm run lint` | No ejecutables contra la línea base; falta build | tasks |
| F12 | LOW | DRIFT | Spec «llegar al elemento concreto» | Plan: contenido → calendario del cliente | Rebaja sin enmendar spec | clarify |
| F13 | LOW | DRIFT | Spec: arreglos técnicos por FTD | T009 corrige guardado en carga | Arreglo no pedido (solo StrictMode) | plan |
| F14 | LOW | Constitución 24 | Decisiones en `harness/decisions.md` | Repo usa `sdd/decisions.md` | Ruta distinta (práctica previa) | constitution |
| F15 | LOW | Carrier | T005/T009 sin Interfaces; firmas `splitWidgets` distintas | — | Firmas incompletas | tasks |
| F16 | LOW | Cobertura | Spec: fallo al marcar hecho | T006 sin caso de error | Sin prueba | tasks |
| F17 | LOW | Ambigüedad | Seguimientos «vencidos o de hoy» | Contrato sin exclusiones | Falta archivado/ganado/perdido y frontera vencido/hoy | plan |
| F18 | LOW | Traza | T005 → AC1 | Sirve a «llegar al elemento» | Traza mal atribuida | tasks |
| F19 | LOW | Duplicación | Tres mapas de criterios | — | Informativo | — |

## Afirmaciones del plan contrastadas
Caché por organización ✅ (solo reserva ante caída, TTL 1 h) · sin ver/editar ✅ · `useToast` con acción ✅ (sileo usa `aria-live`) · `StatStrip` ✅ (sin `href`, con `truncate`) · responsables ✅ · `NOTA` ✅ · `PATCH /api/tasks` ✅ · «12 KPI» ❌ (22) · rutas destino ✅ · «guardado en cada carga» ⚠️ solo en StrictMode.

## Rutas recomendadas
- **specify/clarify:** F1, F12.
- **plan:** F2, F4, F7, F8, F10, F13, F17.
- **tasks:** F3, F5, F6, F9, F11, F15, F16, F18.
- **constitution:** F14.
