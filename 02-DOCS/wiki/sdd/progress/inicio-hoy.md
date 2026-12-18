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
