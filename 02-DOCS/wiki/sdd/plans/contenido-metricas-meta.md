---
type: plan
slug: contenido-metricas-meta
status: approved
timestamp: 2026-12-04T22:00:00Z
---

# Plan — Métricas de Instagram y Facebook (entrega 1)

Aprobado por la dueña el 2026-12-04 («aprueba el plan»). Spec: `specs/contenido-metricas-meta.md`.

## §0 Global constraints
- Solo lectura en Meta: únicamente GET. Ningún POST/DELETE en el recolector.
- Tokens: se abren con `openToken` solo dentro del recolector; nunca a logs, base de datos de estado, UI ni auditoría.
- Un solo reloj: la recolección es un trabajo más de `dailyJobs` (puerta de 24 h ya existente).
- Toda consulta atada a `organizationId` y a la marca; listas con `take`.
- `0` jamás sustituye a «no disponible» (`null`).
- Migración manual en `prisma/sql/`, no aplicada sin OK de la dueña, antes de desplegar.

## §2 Arquitectura
`MetricsCollector` (servicio con dependencias inyectadas) → `MetaInsights` (lector de Graph sobre `GraphHttp`) + `MetricsDb` (puerto; implementación Prisma). Reglas puras en `metrics-rules.ts`.
Decisión principal: cada publicación se mide en cuatro hitos (24 h, 3, 7, 30 días) calculados desde su fecha, sin cola: «toca medir» es una función pura de `publishedAt` y `measuredAt`.

## §3 Contratos
- `isDue(publishedAt, measuredAt, now) -> boolean`; `engagement(m) -> number | null`.
- `MetaInsights.readAccount(net, extId, token) -> {ok, followers, mediaCount, reach} | {ok:false, kind}`.
- `MetaInsights.listMedia(net, extId, token, limit) -> {ok, items[]} | {ok:false, kind}`; `readMedia(...) -> métricas con null por métrica no disponible`.
- `kind`: `NO_PERMISSION | TOKEN | UNAVAILABLE | RATE_LIMIT | NETWORK`.
- Facebook usa el token de página guardado por cuenta (nunca el de usuario). Métricas de página/post se piden una a una y las rechazadas quedan `null`.
- `MetricsCollector.run() -> {accounts, measured, skipped, remaining}`; estado por cuenta: `OK | NO_PERMISSION | RECONNECT | ERROR`.

## §4 Datos
`SocialAccountDaily` (una fila por cuenta y día), `SocialPostMetric` (una por publicación remota; únicas por cuenta+id remoto), tres columnas de estado en `SocialAccount`. Borrado en cascada con la cuenta (cubre desconectar y avisos de eliminación de Meta).

## §5 Pruebas
Mocks de `GraphHttp` y de `MetricsDb`; sin red. Una prueba por criterio de aceptación comprobable sin base de datos real (no duplicar, no inventar ceros, token no filtrado, permiso faltante no rompe publicar, acceso vencido marca reconexión, límite de tasa conserva lo guardado). Los de base de datos real y aislamiento por organización: guardas de consulta existentes + verificación manual.

## §6 Secuencia
T1 reglas → T2 lector → T3 recolector → T4 migración y esquema → T5 conexión (alcances opcionales) y cableado → T6 ranking (API + pantalla) → T7 verificación.

## §7 Riesgos
- Nombres de métricas de Facebook cambian con la versión de Graph (mitiga: una a una, tolerante, estado visible).
- Demografía mensual y botón «actualizar ahora» no entran en esta tanda (siguen en la spec, entrega 1b).

## Tasks
| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 | | Reglas puras de medición | `node --test src/lib/social/metrics-rules.test.ts` verde | — | AC7 | 0 |
| T002 | | Lector de insights de Meta | `node --test src/lib/social/providers/meta-insights.test.ts` verde | T001 | AC4,5,9 | 1 |
| T003 | | Recolector | `node --test src/lib/social/metrics-collector.test.ts` verde | T001,T002 | AC1,3,6,8,9,12,13 | 1 |
| T004 | | Migración y esquema | SQL up/down escritos; `prisma generate` y `tsc` sin errores nuevos | — | AC10 | 2 |
| T005 | | Alcances opcionales y cableado al diario | `connect.test.ts` verde; recolector registrado | T003,T004 | AC6 | 2 |
| T006 | | Ranking (API y pantalla) | prueba de reglas de UI verde; build OK | T003,T004 | AC2,3,5,11 | 1 |
| T007 | | Cierre | `npm test`, tsc sin errores nuevos, eslint, `next build` | all | all | — |
