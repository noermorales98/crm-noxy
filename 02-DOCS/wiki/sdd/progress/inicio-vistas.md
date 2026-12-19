---
type: progress
title: Progreso — Inicio con vistas editables
description: Ledger append-only de la implementación de inicio-vistas (tareas, riesgo, revisión, controles) y cola de decisiones.
tags: [sdd, progress, inicio]
timestamp: 2026-12-19T23:00:00Z
topic: sdd
slug: inicio-vistas
branch: inicio-vistas
---

# Progreso — inicio-vistas

## Tanda 1 — T001, T002, T003, T010 — 2026-12-19
- status: complete
- T001 `7c8ab81`: lógica pura de vistas + `isMissingSchemaError`; rojo por aserción (20 de 24) → verde 24/24.
- T002 `f7a99cf`: `DashboardView` + `activeViewId`, SQL y marcha atrás; probado en `noxy_local` (host localhost): aplicar, revertir, reaplicar, 5 preferencias intactas.
- T010 `97a7883`: `/api/dashboard-views` → módulo `crm`; rojo `kind: auth` → verde.
- T003 `6f5ef15`: widget «Publicaciones de la semana», permiso de Contenido (`access`), clave de caché `:c0/:c1`.
- risk: tier 2 (migraciones) — panel de tres refutadores (correctness, security, tests) registrado en `e07f225`, ronda 1 de 3.
- review: correctness 1 should-fix + 5 nits; security 0 blockers, 1 pregunta + 1 nit; tests 5 should-fix + 3 nits. Corregido en `e07f225`: `select: { widgets, tabs }` en las 4 consultas antiguas de la preferencia (test de contrato rojo→verde); `weekContent` extraído a `loadWeekContent` con la consulta inyectada y probado por comportamiento (permiso, `organizationId`, ventana, orden, `take`, mapeo); filas dañadas en `resolveViews`; nombre que queda vacío tras quitar marcas; día de un dígito.
- controls: tests ✅ (1824/0) build ⏳ (se corre en el cierre) security ✅ (refutador) traceability ✅ (AC1, AC2, AC10, AC15; el resto en tandas 2–3)
- no corregido, a propósito: nit de ordenar `resolveViews` sin desempate (el almacén ordena por `position, createdAt`); `take: 100` corta sin aviso (documentado); `week_content` sin permiso muestra «No hay publicaciones esta semana» (el widget no sabe el permiso); `nameKey` vs collation `utf8mb4_unicode_ci` con emojis/«ß» (P2002 → 409 genérico).

## Tanda 2 — T004, T005 — 2026-12-19
- status: complete
- T004 `34e265a`: servicio con materialización perezosa, almacén Prisma, rutas `POST/PATCH/DELETE/PUT active`, PATCH antiguo hacia la vista activa. T005 `022f848`: Inicio lee las vistas fuera de `withDbFallback` y solo lee.
- risk: `rsc risk` del diff de la tanda = tier 1 (un revisor); se lanzaron los tres igualmente (subir está permitido). Panel registrado, ronda 1 de 3.
- review: correctness 2 should-fix + 3 nits; security 1 should-fix + 3 nits; tests 9 should-fix + 4 nits. Sin blockers.
- corregido en el commit de revisión: tope de 8 y «no borrar la última» bajo concurrencia → `store.lock` (upsert de la preferencia + `SELECT … FOR UPDATE`) como primera operación de cada transacción; probado `FOR UPDATE` contra MySQL local (1 fila bloqueada); `readViews` degrada ante cualquier error (AC11); `ViewConflict` repetido → 409; mapeo ViewError→HTTP, esquemas zod y guard de sesión extraídos a módulos puros con pruebas de comportamiento; PATCH antiguo cae al diseño antiguo ante `not-found`/`ViewConflict` y devuelve lo filtrado; pruebas de userId/orgId, restaurar las tres vistas, persistido de `saveLayout`, 0 filas, posición y recorte.
- controls: tests ✅ (1903/0) tsc ✅ en archivos tocados · build ⏳ (cierre) · security ✅ (refutador)
- sin verificar contra el sistema real: almacén Prisma y rutas HTTP completas (T008); los mutantes de las pruebas añadidas sin fallo previo solo los verificó el refutador, salvo el de `lock`.
- no corregido a propósito: nombres con HTML o caracteres invisibles (el selector debe pintarlos como texto); sin límite de frecuencia en las rutas (igual que el resto del CRM); catálogo duplicado entre `app/page.tsx` y `app/api/dashboard-views/shared.ts`.

## Decision queue
- [blocking] Q1 — Aprobar la fusión de la rama `inicio-vistas` (tier 2: esquema y permisos) y aplicar `prisma/add_dashboard_views.sql` en producción ANTES de desplegar, evidencia: este ledger y `rsc risk`, T002/T010
- [review-after] Q2 — Los fetchers de contenido que ya existían (`contentUpcoming`, `contentInEditing`) no comprueban el permiso de Contenido; ya era así antes de esta rama y la spec dice que no cambian, evidencia: revisión de seguridad tanda 1, T003
- [review-after] Q3 — La clave foránea de `DashboardView` usa `utf8mb4_unicode_ci`; si producción tiene otra collation en `User`/`Organization` el SQL fallará con un error de collation y hay que ajustar el `COLLATE`, evidencia: comentario en `add_dashboard_views.sql`, T002
- [review-after] Q4 — El catálogo de vistas está duplicado en `app/page.tsx` y `app/api/dashboard-views/shared.ts`; si se añade un campo hay que tocar los dos, evidencia: informe de T005, T005
