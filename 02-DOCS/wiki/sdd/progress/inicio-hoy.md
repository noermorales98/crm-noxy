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
_(vacía)_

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
