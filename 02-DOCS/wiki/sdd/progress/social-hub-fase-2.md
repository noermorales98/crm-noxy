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

## Migración aplicada — 2026-12-04
Con el OK explícito de la dueña («aplica lo de la BD») se aplicó `prisma/sql/social-hub-fase-2.up.sql` a la base compartida (MariaDB 11.8). Antes se comprobó, solo en lectura, que no existía nada de la fase 2 y que las tablas `Social*` estaban vacías. Resultado: 6 de 6 sentencias, sin errores; se verificaron las columnas nuevas, el valor `SOCIAL_POST_FAILED` del enum, la tabla `SocialJobRun` y que Prisma las lee. Reversa disponible: `social-hub-fase-2.down.sql`. **Esto retira la condición de despliegue de la tanda A**: el código ya puede subirse sin romper producción, pero el push sigue esperando la orden de la dueña.

## Tanda B (T109–T113 + T117) — 2026-12-04
Estado: **complete** en local, sin subir a `main`. Controles de cierre: `npm test` 1135/1135 · `tsc` 52 (sin cambio) · eslint `src/lib/social` 0 errores (3 avisos anteriores).

| Tarea | Commit | Pruebas nuevas | Mutantes (todos mueren) | Archivos |
| --- | --- | --- | --- | --- |
| T109 medios: video, historias y carrusel | 0d0cbe3 | 16 (+2 de redondeo después) | sin cabecera MP4; presign sin formato; precheck permisivo; sin guardar duración; no descartar al fallar | `media-service.ts` |
| T110 revisión diaria del acceso | 21e8cc1 | 14 | aviso repetido; acusar sin respuesta de Meta; ignorar acceso a datos vencido; aviso previo repetido; un error frena a las demás | `access-check.ts`, `access-db.prisma.ts`, `server.ts` |
| T111 reconciliación + marca diaria | 9f11550 | 11 + 6 + 2 de R2 | borrar con fila viva; sin margen de 24 h; tocar claves ajenas; liberar filas con archivo; sin tope; marca sin liberar; un error tumba a las demás | `reconcile.ts`, `daily-jobs.ts`, `reconcile-db.prisma.ts`, `storage/*` |
| T112 rutas | 4c64cc3 | 10 + 1 de inventario | no revalidar formato; archivos repetidos; perder pieza o tipo; archivo ausente sin 404 | `publisher.ts`, `publisher-db.prisma.ts`, 4 rutas |
| T113 vínculo con el calendario | 569cfdb | 3 + 5 | parcial marca «subido»; marcar sin pieza; el fallo del calendario tumba la publicación; no llamar a la base | `calendar-link.ts`, `publisher.ts` |
| T117 ayuda de errores | 7333d19 | 6 | sin ayuda de reconexión; duración al genérico; «imagen» en la ayuda de espacio | `error-help.ts` |

Riesgo (`rsc risk --base 9831b3d`): tier 2 por `.claude/settings.json` (cambio ajeno, sin commitear, ya presente antes de la fase). Las rutas de esta tanda son clase «default».

Revisión: igual que en la tanda A, **sin revisor de contexto limpio** (los subagentes solo se lanzan si la dueña los pide); autorrevisión + mutantes + pruebas de la fase 1 intactas.

### Desviaciones del plan de esta tanda
- **`StorageProvider.list` trae `lastModified`** (nulo si no se informa o llega ilegible). El plan no lo preveía: sin fecha no se puede cumplir «huérfano de más de 24 h». Nunca se interpreta «sin fecha» como antiguo.
- **Ruta nueva `POST /api/social/media/precheck`**: revisa todos los archivos antes de subir y señala cuál falla (AC1, «rechazo antes de subir señalando cuál»). El plan solo hablaba de `presign`/`confirm`.
- **Tareas diarias con reclamo y liberación** (`SocialJobRun`): se toma la marca antes de correr y se devuelve si la tarea falla o queda a medias, para no perder un día. Sin claves de Meta, la revisión de acceso se salta con `skipped: config` sin ensuciar el registro.
- **La revisión de acceso lee el token cifrado** (para preguntar a Meta con `debug_token`): se añadió `access-db.prisma.ts` a la lista permitida de la prueba que vigila quién toca el token. La respuesta de Meta nunca sale al cliente.
- **Presign hasta 4 GiB** (era 20 MB): cabe en una sola subida a R2; el tope real lo ponen la red y el espacio.
- **Duración con decimales:** se valida el valor real y se guarda redondeado (la columna es entera).


## Tanda C — 2026-12-04 (local, sin subir)
- T114 complete: referencia escrita en `verifications/social-hub-fase-2-pantallas.md` (el usuario pidió seguir con la tanda sin esperar aprobación formal; ajustable).
- T115 complete: composer con tipo, carrusel con orden, video con progreso (XHR), revisión previa por red y `precheck`, descarte de lo subido si falla; estados Procesando/Reintentará/Reconectar; aviso de reconexión; refresco cada 30 s mientras algo procesa. Reglas puras en `ui-rules.ts` con pruebas (`allowsMany`, `acceptFor`, `filesBlock`, `moveItem`, `targetState`, `canRetryTarget`, `needsPolling`, `reconnectNeeded`, `kindForPiece`).
- T116 complete: `PublishToSocialButton` en la ventana de la pieza; la publicación queda vinculada (`contentItemId`) y «subido» lo marca el servidor al completarse.
- T118 complete: guía de verificación manual (pendiente de ejecutar) enlazada en el índice. Sin variables de entorno nuevas.
- Controles: npm test 1146/1146; tsc 52 (base); eslint 0 errores en `src/components/social` y `src/lib/social`; verificación a 375 px NO hecha en navegador (queda en la lista manual, fila 9).
- Commit: b49f860.

## Borrado de publicaciones — 2026-12-04 (FTD, local)
- Pedido tras la verificación manual del usuario («todo funciona»). Proveedor `MetaProvider.remove`, `Publisher.deletePost`, `PublisherDb.deletePost`, ruta `DELETE /api/social/posts/:id[?scope=crm]`, botón «Borrar publicación» con confirmación en el detalle del día (checkbox «También borrarla en…», lista de fallos, «Borrar solo del CRM»).
- Evidencia: 17 pruebas nuevas (proveedor 6, servicio 11) + 2 de reglas de pantalla; 7 mutantes del borrado, todos muertos tras añadir 2 pruebas; npm test 1164+/pass; tsc 52; eslint 0 errores.
- Pendiente de comprobar con cuentas reales: que Instagram acepte el borrado con el permiso actual.

## Detalle de errores de Meta — 2026-12-04 (FTD, rama `fix/meta-error-detail`, local)
- Módulo `src/lib/social/meta-error-detail.ts`; proveedor (`classify`) adjunta el detalle; publicador lo guarda en `errorDetail`; `GET /api/social/posts` lo expone validado; Social Hub muestra resumen accionable y «Detalles técnicos».
- Evidencia: 41 pruebas nuevas (módulo 14, proveedor 10, publicador 12, reglas de pantalla 7 + ajuste de 2 aserciones); mutantes 13 + 2 (los 2 supervivientes se mataron con pruebas nuevas); npm test 1208/1208; tsc 52 (base); eslint 0 errores; `next build` OK (con `DATABASE_URL` falsa solo para compilar).
- Migración preparada y SIN aplicar: hay que aplicarla ANTES de desplegar (sin la columna, publicar y leer publicaciones fallan). Reversa incluida.
- No se hizo ninguna llamada a Meta ni se tocó el Reel existente.

## 2026-12-04 — Elegir páginas de Facebook y cuentas de Instagram por cliente
- Problema: el regreso de Meta conectaba **todas** las páginas al cliente sin preguntar, y redirigía sin `cliente`, así que la pantalla volvía al primer cliente y no mostraba ni los avisos ni los errores.
- Cambio: el callback ya no conecta nada. Guarda el acceso del usuario cifrado en una cookie de 15 min (`noxy_social_pick`, solo para `/api/social/connect/meta`) y manda a `?cliente=…&elegir=1`. `GET /api/social/connect/meta/pages` lista páginas e Instagram con su estado (libre, ya aquí, en otro cliente) sin tokens; `POST` conecta solo lo marcado, releyendo las páginas con el acceso guardado. Sin migración.
- Una cuenta que ya está en otro cliente se muestra bloqueada con el nombre de ese cliente (no se mueve).
- Las pruebas de `connect.test.ts` que esperaban «conecta todo en el callback» se reescribieron a propósito: ahora exigen que el callback no cree nada.
- Verificación manual pendiente: conectar dos clientes con páginas distintas desde Social Hub.
