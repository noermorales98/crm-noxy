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

## Tanda 3 — T006, T007, T008 — 2026-12-19
- status: complete (T009 en curso)
- T006 `cbca34d`: `DashboardViewSwitcher` y `NewViewDialog` (selector con scroll interno, 44 px, menú ⋯, diálogos con `useDialog`, confirmación de borrar y restaurar). T007 `4790767`: el personalizador guarda en la vista activa, cambia pidiendo datos en tandas de 12, recuerda la última vista con antirrebote. T008 `5aeb0de`: verificación en navegador y contra MySQL local (`verifications/inicio-vistas-2026-12-19.md`).
- risk: `rsc risk` del diff de la tanda = tier 1; se lanzaron los tres refutadores igualmente. Panel registrado sobre `de4e068`, ronda 1 de 3.
- hallazgos de T008 (navegador/MySQL), corregidos: transacción en `READ COMMITTED` (el `SELECT` del upsert fijaba la instantánea y el bloqueo no servía: 9 vistas con tope 8, 0 vistas tras dos borrados a la vez); el texto `sr-only` de «Ver todo» ensanchaba la página 87 px (`relative` en la fila de pestañas); faltaba el aviso discreto de AC11.
- review: correctness 5 should-fix + 3 nits; security 3 nits (+ 1 pregunta sobre CSRF del POST, patrón anterior del repositorio); tests 7 should-fix + 2 nits. Sin blockers.
- corregido (`de4e068`): estado local de vistas con secuencia de respuestas, reintento de guardado por vista, crear abre la vista nueva y borrar elige la anterior relativa a la pantalla, aviso con «Reintentar» si faltan datos, `key` estable entre `preset:` e id real, nombres sin invisibles ni controles bidi, funciones puras con pruebas de comportamiento y contratos de fuente por bloque; mutantes del refutador de pruebas ahora mueren.
- controls: tests ✅ (1975/0) · tsc ✅ (0 errores) · build ✅ · eslint: los archivos de la rama no añaden errores (el único es un `icon: any` ya existente en `main`); el total global da 627 errores frente a la línea base de 621 y NO pude contrastarlo en `main` (eslint se cae allí), línea base dudosa · security ✅ (refutador)
- sin verificar: móvil real (la emulación de 375 px del panel recorta); dos pestañas guardando a la vez en el navegador; la consulta `FOR UPDATE` contra el MySQL de producción (solo local).

## Decision queue
- [blocking] Q1 — Aprobar la fusión de la rama `inicio-vistas` (tier 2: esquema y permisos) y aplicar `prisma/add_dashboard_views.sql` en producción ANTES de desplegar, evidencia: este ledger y `rsc risk`, T002/T010
- [review-after] Q2 — Los fetchers de contenido que ya existían (`contentUpcoming`, `contentInEditing`) no comprueban el permiso de Contenido; ya era así antes de esta rama y la spec dice que no cambian, evidencia: revisión de seguridad tanda 1, T003
- [review-after] Q3 — La clave foránea de `DashboardView` usa `utf8mb4_unicode_ci`; si producción tiene otra collation en `User`/`Organization` el SQL fallará con un error de collation y hay que ajustar el `COLLATE`, evidencia: comentario en `add_dashboard_views.sql`, T002
- [review-after] Q4 — El catálogo de vistas está duplicado en `app/page.tsx` y `app/api/dashboard-views/shared.ts`; si se añade un campo hay que tocar los dos, evidencia: informe de T005, T005
- [review-after] Q5 — Al crear una vista, la vista nueva se abre sola (la spec decía «when la abre»; decidido por el agente al corregir un salto a una vista obsoleta), evidencia: comentario en `DashboardCustomizer.tsx` y `dashboard-views-state.ts`, T007
- [review-after] Q6 — El `failedSave` tiene un solo hueco: si fallan guardados de dos vistas distintas, el aviso solo conserva el último; y mientras faltan datos de una vista los widgets pueden mostrar ceros junto al aviso «No se pudieron cargar algunos datos», evidencia: informe de la corrección de la tanda 3, T007
- [review-after] Q7 — La línea base de eslint (621) no se pudo contrastar: `npx eslint .` da 627 errores en el worktree y se cae en la carpeta principal; la diferencia no viene de esta rama, evidencia: control de cierre, T009
- [review-after] Q8 — El POST de creación acepta cualquier `Content-Type` porque usa `req.json()` y depende de `SameSite` de la cookie de sesión (patrón del repositorio, no de esta rama), evidencia: revisión de seguridad tanda 3, T004
