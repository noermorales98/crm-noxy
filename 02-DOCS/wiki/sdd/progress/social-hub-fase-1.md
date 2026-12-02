---
type: progress
title: Progreso — Social Hub, fase 1
slug: social-hub-fase-1
timestamp: 2026-12-02T00:00:00Z
topic: sdd
---

# Progreso — Social Hub, fase 1
Base de la fase: `01f5283`. Ledger append-only.

## T001 — 2026-12-02
- status: complete (sin commit: pendiente de permiso de la dueña)
- red/green: tarea de esquema; done-check = `npx prisma validate` y `npx prisma generate`. Antes del cambio los modelos no existían (`prisma.socialAccount` indefinido); ahora los 7 delegados existen.
- contraste: SQL manual vs `prisma migrate diff` para las 7 tablas: tipos, nulabilidad y valores por defecto coinciden (solo `INT` vs `INTEGER`, sinónimos).
- files: prisma/schema.prisma, prisma/sql/social-hub-fase-1.up.sql, prisma/sql/social-hub-fase-1.down.sql
- decisión de diseño: `network`/`status` como texto (no enum) para sumar redes sin migrar; `StorageAlert` sin `clearedAt` (la fila se borra al reiniciar el aviso); `SocialMedia.bytes` es `Int` (un archivo ≤ 8 MB; las sumas se hacen con agregado); `SocialMedia.postId` con `SetNull` para no perder la reserva de bytes de un archivo vivo; `SocialMedia.contentClientId` añadido para purgar por cliente y para subidas sin publicación.
- risk: tier 1 (`rsc risk`), 1 revisor. **Revisión independiente: no ejecutada** (requiere lanzar un subagente y no me lo has pedido); revisión propia: SQL contrastado contra Prisma, `down` en orden inverso, nada aplicado a la base.
- controls: tests no tocados · tipos: sin cambios en el conteo base · build: no ejecutado en esta tarea · security: sin secretos en el diff · traceability: AC3, AC6, AC8, AC11, AC14, AC16 (habilita).

## T001 — corrección de riesgo — 2026-12-02
- `rsc risk` sobre el diff real: **tier 2** (clases: migrations, harness, docs, default), 3 refutadores y aprobación humana. Mi pronóstico de tier 1 y la línea «risk: tier 1» de la entrada anterior quedan corregidos: manda el nivel calculado.
- Revisión por panel: **no ejecutada** (necesita lanzar los tres refutadores como subagentes; falta autorización de la dueña). Hasta entonces T001 queda estacionada, no cerrada.

## Decision queue
- [blocking] Q1 — Aplicar `prisma/sql/social-hub-fase-1.up.sql` a la base de producción de Hostinger (T002), solo con el OK explícito de la dueña tras ver el SQL, T002.
- [blocking] Q2 — T001 es tier 2: lanzar el panel de tres refutadores (correctness, security, tests) sobre el SQL y el esquema, y aprobación humana de la dueña, T001.
