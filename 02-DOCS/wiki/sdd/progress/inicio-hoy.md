---
type: progress
title: Progreso — Inicio guía: franja «Hoy»
description: Registro append-only del bucle de implementación de inicio-hoy.
tags: [sdd, progress, inicio]
timestamp: 2026-12-18T19:00:00Z
topic: sdd
slug: inicio-hoy
---

# Progreso — inicio-hoy

> [Plan](../plans/inicio-hoy.md) · rama `inicio-hoy` · worktree `.worktrees/inicio-hoy`

## Línea base — 2026-12-18
- `npm test`: 1467 pass, 0 fail.
- `npx tsc --noEmit`: 0 errores (más estricto que el tope de 52 de la constitución; se usa 0 como suelo).
- Lote 1 en paralelo (archivos disjuntos): T001–T002, T004, T005, T007–T008.

## Decision queue
- [review-after] Q1 — Etiquetas heredadas ambiguas en la franja sin icono («Activas», «En progreso», «Pendientes», «Clientes activos»); se mantuvieron porque AC14 pide la misma etiqueta; renombrar es decisión de la dueña (tanda de textos/clarify), ledger L4, T008
- [review-after] Q2 — La línea base de eslint de la constitución (572, del 2026-11-06, nunca re-medida) está desfasada: el commit base a056c8c ya da 744 problemas (621 errores) y esta rama no añade ninguno; actualizar la línea base es decisión de la dueña (constitución P8), verifications/inicio-hoy-2026-12-18.md, T010
- [review-after] Q3 — `sidebar/summary` y la pantalla de Tareas muestran las tareas de solo fecha un día antes en America/Cancun (mismo desfase corregido en «Hoy», L29); arreglo fuera de esta rama, reviews/inicio-hoy.md, closing

## T001–T002 — 2026-12-18
- status: complete
- red: `node --test src/lib/today.test.ts` → 13 fail con stub (AssertionError, sin errores de import)
- green: mismo comando → 13 pass
- files: src/lib/today.ts, src/lib/today.test.ts
- risk: tier 1 (default) — 1 revisor
- review: 2 reportados → 2 únicos → 0 confirmados como defecto (L1 nit: fila futura → se cubre en T003 con caso «mañana»; L2 question: empate por fuente/id es lo que fija el plan §3) — ronda 1, pass
- controls: tests ✅ (1506 pass) · build/tsc ✅ (0) · security n/a (puro, sin entrada externa) · traceability ✅ (AC1, AC4, AC5, AC11, AC12)
- decision: formas de fuentes TaskSrc/FollowUpSrc/ContentSrc/ApptSrc fijadas aquí; T003 mapea a ellas

## T005 — 2026-12-18
- status: complete
- red: el agente no conservó la salida; demostrado por el orquestador con stub `resolveTaskFocus → null`: 3 fail / 1 pass (aserciones)
- green: `node --test src/lib/task-focus.test.ts` → 4 pass
- files: app/tasks/page.tsx, src/lib/task-focus.ts, src/lib/task-focus.test.ts
- risk: tier 1 — 1 revisor
- review: ronda 1 → 4 hallazgos (1 should-fix efecto repetido por dependencias de más, 1 question foco, 2 nit) → todos corregidos; ronda 2 → pass, 0 hallazgos
- controls: tests ✅ · tsc ✅ (0) · eslint ✅ sin errores nuevos (10 preexistentes en page.tsx) · security n/a · traceability ✅ (AC1 destino de fila, AC13 teclado)
- verificación en navegador: pendiente para T010

## T007–T008 — 2026-12-18
- status: complete
- red: `node --test src/lib/dashboard-layout.test.ts` → 6 fail / 1 pass con stubs; registro: test de alertas falló («followups_overdue: stat() sin flag») antes del arreglo
- green: dashboard-layout 7 pass; dashboard-stats-registry 3 pass
- files: src/lib/dashboard-layout.ts(+test), src/lib/dashboard-stats-registry.test.ts, src/lib/dashboardWidgets.tsx, src/components/ui/StatStrip.tsx, src/components/dashboard/DashboardGrid.tsx
- risk: tier 1 — 1 revisor por ronda
- review: ronda 1 → 5 (2 should-fix confirmados por finding-verifier: alerta perdida en 3 KPI, multimoneda recortada; 1 question etiquetas; 2 nit) → should-fix y nit de test corregidos, nit a11y aceptado, question aparcada (Q1 review-after); ronda 2 → pass
- controls: tests ✅ (1513) · tsc ✅ (0) · eslint ✅ sin nuevos (icon:any preexistente) · security n/a · traceability ✅ (AC14–AC16)
- verificación visual: pendiente para T010

## T004 — 2026-12-18
- status: complete
- red: ronda 1 → con stubs, fallos por aserción (`actual {ok:false,status:404}`); ronda 2 → el rojo falló por import (`UndoConflictError` no exportado), por eso el revisor de ronda 2 hizo mutation testing: 8/8 mutantes muertos
- green: `node --test src/lib/follow-up-complete.test.ts` → 19 pass
- files: src/lib/follow-up-complete.ts(+test), app/api/deals/[id]/follow-up/route.ts
- risk: tier 1 — 1 revisor por ronda
- review: ronda 1 → 3 (1 should-fix carrera en complete confirmado por finding-verifier; 1 nit doble undo 500; 1 question undo pisa fecha nueva) → todos corregidos con escrituras condicionales (updateMany/deleteMany + count) y sentinela que revierte la transacción; ronda 2 → pass
- controls: tests ✅ (1513) · tsc ✅ (0) · eslint ✅ · security ✅ (org-scope en todas las escrituras, 403 por middleware /api/deals→crm, zod, sin IDOR en activityId) · traceability ✅ (AC8, AC9)
- límite: la ruta no tiene test propio; el rollback real se verifica en navegador en T010

## T003 — 2026-12-18
- status: complete
- red: por import (`appointmentWhere` no exportado), no por aserción → compensado con mutation testing del revisor (25 mutantes) y del orquestador
- green: `node --test src/lib/today-data.test.ts` → 17 pass
- files: src/lib/today-data.ts, src/lib/today-data.test.ts
- risk: tier 1 — 1 revisor por ronda
- review: ronda 1 → 4 (2 should-fix huecos de test: org-scope en contenido/citas y límites de zona horaria, reproducidos con mutantes supervivientes; 2 nit) → tests añadidos, 4/4 mutantes ahora muertos; separador «—»; nit del adaptador Prisma sin test aceptado (se verifica en navegador en T010); ronda 2 → pass
- controls: tests ✅ (1530) · tsc ✅ (0) · eslint ✅ · security ✅ (organizationId en todas las consultas, solo tareas propias, contenido tras permiso) · traceability ✅ (AC1, AC3, AC4, AC5, AC11, AC12)
- decisiones: límite `lt: startOfNextDay`; nextAppointment solo en estado vacío; zona por defecto America/Cancun

## T006 — 2026-12-18
- status: complete
- commit: 46214ac
- red: `node --test src/lib/today-actions.test.ts` → pass 15 / fail 6 por aserción (carrera de deshacer, claves de undo, noticeSeq) antes del arreglo de la ronda 1
- green: 21/21; suite completa 1551/0
- files: app/page.tsx, src/components/dashboard/TodayStrip.tsx, src/components/dashboard/DashboardCustomizer.tsx, src/lib/today-actions.ts, src/lib/today-actions.test.ts
- risk: tier 1 — un revisor por ronda
- review: ronda 1 → 8 hallazgos (L19–L26, fixed); ronda 2 → 1 (L27 foco con teclado, fixed); ronda 3 → 0, pass
- browser (BD local noxy_local, tareas «[QA local]»): teclado marcar hecho → foco a «Deshacer» y BD isCompleted=1; deshacer → fila vuelve, foco a su «Marcar hecho», BD isCompleted=0; fallo de red simulado → «No se guardó», fila vuelve, foco a su «Marcar hecho»
- controls: tests ✅ tsc 0 ✅ eslint 0 en los archivos ✅ build ✅ traceability ✅ (AC1–AC5, AC10)
- decision: markOk durante un deshacer en curso no pisa `last` (B queda hecha sin «Deshacer»); se evita encolar dos deshacer

## T009 — 2026-12-18
- status: complete
- commit: 8784e3a
- red: `node --test src/lib/dashboard-layout.test.ts` → pass 7 / fail 4 por aserción (reorderInGroup con stub)
- green: 12/12 (incluye frontera from === longitud, L28); suite completa 1556/0
- files: src/lib/dashboard-layout.ts, src/lib/dashboard-layout.test.ts, src/components/dashboard/DashboardGrid.tsx, src/components/dashboard/DashboardCustomizer.tsx
- risk: tier 1 — un revisor
- review: ronda 1 → 1 nit (L28 hueco de test de frontera, fixed; mutante comprobado muerto); pass
- browser (BD local, 1440×900): al cargar Inicio y al entrar en «Personalizar» 0 PATCH; reordenar una cifra con teclado → 1 PATCH y queda en «Cifras»; quitar un widget → guardado; tras recargar se conservan orden y quitado; sin cifras → «Aún no tienes cifras: añádelas desde el panel». Preferencia restaurada después.
- controls: tests ✅ tsc 0 ✅ eslint 0 en los archivos ✅ build ✅ traceability ✅ (AC15)
- decision: guardar con refs de último valor y debounce de 500 ms desde los manejadores; el array guardado queda [...cifras, ...widgets] solo tras una acción

## T010 — 2026-12-18
- status: complete
- verification: 02-DOCS/wiki/sdd/verifications/inicio-hoy-2026-12-18.md (pass)
- controls: tests 1556/0 ✅ tsc 0 ✅ eslint 744 = base, 0 nuevos ✅ build ✅
- browser: recorrido Tab anotado; capturas 1440×900 y 375×812; seguimiento de deal hecho/deshacer verificado en BD local
- critique: 27/40 (antes 22/40); F1, F2, F3 fixed; quedan 14 P2 y 9 P3 para polish/FTD
- decision: Q2 review-after (línea base eslint desfasada)
- datos de prueba borrados de la BD local

## Cierre — 2026-12-18
- status: complete
- main fusionado: e6bbeb4 (solo docs)
- revisión de cierre: reviews/inicio-hoy.md — ronda 1: L29, L30 fixed (96cfaa6), L31 parked (Q1); ronda 2: pass
- controls: tests 1558/0 ✅ tsc 0 ✅ eslint = base ✅ build ✅
- risk: tier 1 — sin aprobación humana obligatoria; sin push (main despliega en Vercel)

## Q2 cerrada — 2026-12-18
- La dueña aprobó actualizar la línea base de eslint; la constitución pasa a v1.0.2 con 621 errores (P8 y DoD) y `config.yaml` igual. Q2 queda resuelta.
