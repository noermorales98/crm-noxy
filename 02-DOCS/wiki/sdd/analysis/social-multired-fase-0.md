---
type: analysis
title: Análisis de consistencia — Social Hub fase 0 multi-red
description: Cruce de constitución, spec, plan y tareas antes de escribir código.
tags: [sdd, analyze, social-hub, multi-red]
timestamp: 2026-12-07T00:00:00Z
topic: sdd
slug: social-multired-fase-0
---

# Análisis — social-multired-fase-0

Solo lectura. Resultado: **sin bloqueos**; 3 observaciones que no cambian el plan.

## Cobertura

- Los 13 criterios (AC1–AC13) tienen al menos una tarea; las 22 tareas apuntan a un criterio. Sin tareas huérfanas ni criterios sin cubrir.
- AC7 (producción) y AC9 (capturas) son verificaciones manuales (T019, T018): correcto, no hay forma automática.

## Contradicciones y duplicados

- Ninguna entre constitución (#5–#16, #11, #23), spec y plan. «Sin migraciones» y «Meta no cambia» están en §0 y se vigilan en T003, T021.
- T009 y T017 editan `server.ts`: ya van en serie (T017 depende de T009).

## Observaciones

1. **Riesgo.** El plan prevé tier ≤ 1. Esta fase maneja tokens; si `rsc risk` sobre el diff real da 2, la tarea se aparca en la cola de decisiones y el resto sigue.
2. **`deletePost`.** El publicador abre (descifra) el token antes de llamar a `provider.remove`. Con el envoltorio, una red ajena no envía nada a ninguna API, pero el descifrado local sigue ocurriendo. No sale del proceso; se deja así y se prueba que `inner` no se invoca.
3. **T019 lee la base de producción.** `.env` solo trae una `DATABASE_URL`; la consulta es un único `SELECT … GROUP BY` de solo lectura y no se pega ninguna credencial en los archivos.

Veredicto: **PASS**, se puede pasar a `implement`.
