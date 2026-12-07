---
type: progress
title: Progreso — Social Hub fase 0 multi-red
description: Libro de avance de la implementación (autopiloto).
tags: [sdd, progress, social-hub, multi-red]
timestamp: 2026-12-07T00:00:00Z
topic: sdd
slug: social-multired-fase-0
---

# Progreso — social-multired-fase-0

Modo: **autopiloto** (la dueña lo pidió el 2026-12-07). Rama `feat/social-multired-fase-0`, worktree `.worktrees/social-multired-fase-0`. Sin push a `main`.

## Línea base (T001, medida antes de cambiar código)

| Medida | Valor |
| --- | --- |
| `npm test` | 1337 pruebas, 1337 pasan, 0 fallos |
| `npx tsc --noEmit` | 52 errores `TS` (preexistentes) |
| `npx eslint app src auth.ts auth.config.ts middleware.ts` | 744 problemas (621 errores, 123 avisos) |

## Tareas

- T001–T017 ✅ hechas con revisión por tanda (A, B, C; ver verificación). T005 y T009 se hicieron junto a su prueba en rojo (rojo observado por «módulo no encontrado»); T015 se escribió prueba e implementación juntas (rojo no observado).
- T019 ✅ producción: solo FACEBOOK (1) e INSTAGRAM (1).
- T020 ✅ 1379 pruebas, tsc 52, eslint 744, build OK. T021 ✅ sin diff en `prisma/`.
- T018 ⏳ revisión visual pendiente de la dueña. T022 ✅ cierre en `verifications/social-multired-fase-0-2026-12-07.md`.

Cambio frente al plan: las fábricas viven en `access-db.factory.ts` / `metrics-db.factory.ts` (los `*.prisma.ts` importan el alias `@/` y el runner no lo resuelve); `NetworkAudit.unsupportedAccounts` recibe un cursor `afterId`.

## Decision queue

- [review-after] Q1 — pantalla de Facebook/Instagram sin capturas antes/después; la dueña confirma que se ve igual, verificación social-multired-fase-0, T018
- [review-after] Q2 — cuentas ajenas heredadas con cuenta desconectada se quedan PENDING con aviso de reconectar (no pueden crearse ya; hoy no hay ninguna), publisher.ts runTarget, T009
- [review-after] Q3 — sin push a main: la dueña pide el despliegue; tras él, reconectar Facebook y pulsar «actualizar ahora», T022
