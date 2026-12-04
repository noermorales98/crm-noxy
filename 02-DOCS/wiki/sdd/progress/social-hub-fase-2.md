---
type: progress
title: Progreso — Social Hub, fase 2
slug: social-hub-fase-2
timestamp: 2026-12-04T00:00:00Z
topic: sdd
---

# Progreso — Social Hub, fase 2
Base de la fase: `2e3466e` (spec y plan en `main`). Ledger append-only. Línea base al empezar: tests 993, `tsc` 52, eslint sin errores en `src/lib/social`.

## Tanda A (T101–T108) — 2026-12-04
Estado de todas: **complete** en local. **No se han subido a `main`** (ver «Condición de despliegue»).

| Tarea | Commit | Rojo → verde | Mutantes (todos mueren salvo nota) | Archivos |
| --- | --- | --- | --- | --- |
| T101 reglas de formato | f42b6c3, 41cd511 | 12 pruebas; rojo por aserción | quitar el máximo del carrusel | `rules/format.ts` |
| T102 reintentos | 5901953 | 6 pruebas | quitar la regla de lo incierto | `rules/retry.ts` |
| T103 borrado y PROCESSING | 7497961 | 6 pruebas nuevas; solo «permanente» estaba en rojo | borrar con PROCESSING; no borrar nunca | `rules/retention.ts` |
| T104 migración | 537082a | `prisma validate`; `up`/`down` en un MySQL desechable (no la base real) | — | `prisma/sql/social-hub-fase-2.*.sql`, `schema.prisma` |
| T105+T106 Meta | 225db60 | 21 pruebas | token a URL ajena; orden del carrusel; publicar al iniciar; copiar texto de Meta | `providers/meta.ts` |
| T107 publicador | 39cf540 | 14 pruebas | incierto reintenta; sin reclamo atómico; sin 30 min; consulta gasta intento. **M3 sobrevivió** (equivalente: ver nota) | `publisher.ts`, `publisher-db.prisma.ts` |
| T108 cron | ec4ae2d | 7 pruebas | sin presupuesto; reap repetido; un error tumba al resto | `scheduler.ts`, `scheduler-db.prisma.ts` |

Controles de cierre de tanda: `npm test` 1060/1060 · `tsc` 52 · eslint `src/lib/social` 0 errores (3 avisos que ya existían) · `npx prisma validate` y `generate` ok.

Riesgo (`rsc risk`): las rutas de cada tarea son clase «default». El tier 2 que marca la herramienta sobre el árbol completo viene de `.claude/settings.json` (cambio ajeno ya existente, no es de esta fase).

Revisión: **no se lanzó el revisor de contexto limpio por tarea** que pide el método, porque en esta sesión los subagentes solo se lanzan si la dueña lo pide. Se sustituyó por autorrevisión, mutantes sobre cada regla crítica y las pruebas de la fase 1 intactas. Queda abierto pedirlo antes de integrar.

### Desviaciones del plan (todas registradas en `decisions.md`)
- **Esperas de reintento:** 5 min y 30 min (no 5 min, 30 min y 2 h): con 3 intentos en total solo hay 2 esperas.
- **`failKind`:** columna nueva en `SocialPostTarget` (PERMANENT | TRANSIENT | UNKNOWN | RECONNECT). El plan no la tenía; hace falta para borrar de inmediato un video que la red rechazó, y para no reintentar lo incierto.
- **`SOCIAL_POST_FAILED`:** valor nuevo del enum de notificaciones (aviso al agotar los intentos).
- **`SocialMedia.durationSec`:** columna informativa para el video.
- **`validateFormat`** devuelve el resultado por red (`byNetwork` y `publishable`), no un único veredicto: el spec pide poder publicar en las redes que sí lo admiten.
- **`MetaProvider`**: `start`/`check`/`finish` en vez de esperar dentro de la petición; `GraphHttp` admite cabeceras para la subida de Facebook por URL.
- **Equivalente M3:** un fallo permanente ya fija los intentos en el máximo, así que el archivo se borra por esa vía aunque se pierda `failKind`; la regla de `failKind` tiene su prueba directa (T103).

### Condición de despliegue (constitución #15)
El código de T107/T108 lee y escribe `failKind`, `SocialPost.kind` y `SocialMedia.durationSec`. **No se debe hacer push a `main` hasta que la migración `social-hub-fase-2.up.sql` esté aplicada en la base**, porque cada lectura del publicador fallaría en producción. La migración solo añade columnas y una tabla; no aplica sin el OK de la dueña.

### Pendiente de verificar con cuentas reales (no se puede automatizar)
Publicación con varias fotos en Facebook (`attached_media`), Reels y historias de Facebook por `rupload.facebook.com`, el límite diario de Instagram (la documentación se contradice) y el tiempo real de procesamiento.
