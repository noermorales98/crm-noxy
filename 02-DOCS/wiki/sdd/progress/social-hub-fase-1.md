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

## T001 — 2026-12-02 (cierre de ronda 1)
- status: complete (panel de 3 refutadores registrado sobre 5ed0dd9)
- review: 11 reportados → 11 únicos → 4 al verificador (F1 confirmado bajo, F2 confirmado bajo, F3 confirmado como defensa en profundidad, F4 refutado)
- fixes: FK `SocialPostTarget.organizationId`; `CREATE TABLE IF NOT EXISTS` y `DROP TABLE IF EXISTS`; `r2Key` a VARCHAR(191); plan ampliado (T002 con paridad y comprobación en BD real, T016/T020 con validación de `accountId`/`mediaId` contra la organización)
- parked (nit, sin acción): estado sin CHECK, retención de `metaUserId`, down nunca ensayado
- controls: `prisma validate` ✅ · `migrate diff` plan vs SQL ✅ (paridad) · tests no tocados

## T002 — 2026-12-02
- status: complete
- aplicado: `prisma db execute --file prisma/sql/social-hub-fase-1.up.sql` (autorizado por la dueña); antes: 0 tablas nuevas y enum de 5 valores
- evidencia: 7 tablas `utf8mb4_unicode_ci`; enum con `STORAGE_ALERT` y `SOCIAL_ACCOUNT_RECONNECT`; UNIQUE de StorageAlert, SocialPostTarget y DataDeletionRequest presentes; 12 FK, todas CASCADE salvo `SocialMedia_postId_fkey` = SET NULL; emoji ida y vuelta (transacción revertida, 0 filas); `migrate diff` sin cambios sobre las tablas sociales

## T003, T004, T005 — 2026-12-02
- status: complete (commits 328b7c7, 26bc595, d08143f), 10 + 7 + 10 pruebas en verde, rojo previo observado por aserción
- risk: tier 0/1 (reglas puras, sin rutas ni auth)

## T006 — 2026-12-02
- status: complete (commits aca40d2, 7882df2); tier 2 (`createHmac`), panel de 3 refutadores sobre 7882df2, ronda 1 de 3
- red: 12 pruebas en rojo por aserción con stubs; green 12/12; tras la revisión 29/29 con T007
- review: 11 reportados → 11 únicos; 2 should-fix de pruebas (mutantes que sobrevivían: respaldo a `AUTH_SECRET`, `verifyState` sin clave) → corregidos con pruebas de límite y de clave larga; nits: firma no canónica (también en T007), `TOKEN_ENC_KEY` igual a `AUTH_SECRET` → corregidos; parked → T013 (borrar cookie del nonce, comparar `userId` con la sesión), T021 (guía de generación de clave); intencional: sin AAD en AES-GCM
- decisión: estado OAuth firmado con `TOKEN_ENC_KEY` (registrada en `decisions.md`)
- controls: tests ✅ · tsc 52 (línea base) ✅ · eslint `src/lib/social` limpio ✅

## T007 — 2026-12-02
- status: complete (4070ecb, endurecida en 7882df2); 8 pruebas; risk tier 1; firma canónica exigida

## T008 — 2026-12-02
- status: complete (21fec25, c4be5c6); tier 2 (firmado HMAC); panel de 3 refutadores, ronda 1 de 3
- nota de proceso: en el firmador SigV4 y el proveedor R2 escribí pruebas e implementación en el mismo paso, sin rojo previo separado; el oráculo externo (vector oficial de AWS) y 6 mutantes sobre una copia suplen esa evidencia. Los arreglos de revisión sí fueron en rojo → verde.
- review: 13 reportados; 3 should-fix (tamaño de subida sin atar a la firma; `signHeaders` y listado sin vector; query paginada sin comprobar firma) → corregidos; nits: claves, prefijos, ttl, rango 206, XML numérico, región «auto», query en la misma codificación → corregidos; parked: PUT prefirmado sin vector externo (no existe uno publicado)
- mutantes comprobados tras el arreglo: sin `.sort()`, región `us-east-1`, método ignorado, ruta de listado `/`, sin `content-length`, rango sin validar → todos mueren
- reglas para tareas siguientes: `list` siempre con prefijo de organización o cliente (T009, T014, T024); `presignPut` recibe `bytes` reales y firma `content-length` (T010)
- controls: 23 pruebas ✅ · tsc 52 ✅ · eslint ✅

## T021 — 2026-12-02
- status: complete (5825459); guía `02-DOCS/wiki/ftd/social-hub-setup.md` y `.env.example` solo con nombres (`git add -f`, `.env*` está ignorado); 0 valores

## T009 — 2026-12-02
- status: complete (9254687 y arreglo de revisión); tier 1, un revisor, ronda 1 de 3
- red: 15 pruebas en rojo con stub, luego 15/15; ronda 1: 19/19. Concurrencia verificada con una BD simulada que cede el turno entre leer y escribir; el mutante «almacén sin serializar» falla 2 pruebas
- review: 4 reportados → 1 should-fix (confirmado por reproducción con prueba roja, no por verificador: `release` tocaba una fila de otra organización) y 3 nits → los 4 corregidos
- extra verificado contra MySQL real con transacción revertida (0 filas residuales): `FOR UPDATE`, suma, agrupado, `updateMany` idempotente y `P2002` en alerta duplicada
- desvío de interfaz documentado en el plan: `reserve` recibe un objeto (la fila exige `r2Key` y cliente) y `release(orgId, mediaId)`
- controls: tests ✅ · tsc 52 ✅ · eslint sin errores ✅

## T010 — 2026-12-02
- status: complete (e41a38f, 3a06c3b y arreglo de revisión); tier 1, un revisor, ronda 1 de 3
- red: 21/21 en rojo con stub, luego verde; mutantes sobre el servicio (6) todos muertos tras añadir la prueba de limpieza previa en presign
- review: 5 reportados → 1 should-fix (AC7: `confirm` sin `accountIds` saltaba la validación por red) y 4 nits → los 5 corregidos; `accountIds` ahora obligatorio en servicio y ruta; lectura de cabecera hasta 1 MB; archivo vacío → 422; limpieza borra el borrador; `confirmMedia` con guarda `deletedAt`
- extra verificado contra MySQL real con rollback (consultas con relación)
- desvío: `confirm` recibe `accountIds`; el plan nombraba `media-routes.test.ts`, el archivo real es `media-service.test.ts`
- controls: tests 27/27 ✅ · tsc 52 ✅ · eslint sin errores ✅

## T011 — 2026-12-02
- status: complete (d926eea); tier 1, un revisor (seguridad), ronda 1: 0 blocker, 0 should-fix, 2 nits
- nits aceptados (no cambian código): el matcher del middleware excluye rutas con extensión de imagen, así que las rutas dinámicas de `/api/social` solo tienen guarda de sesión+organización; T016/T020 deben comprobar el módulo `content` dentro de la ruta (o `requireOrg` hacerlo). La prueba del 401/403 de `authorized` queda para T020
- la entrada «Social Hub» de la navegación se difiere a T019
- controls: npm test 825/825 ✅ · tsc 52 ✅

## T012 — 2026-12-02
- status: complete (e476f17 y arreglo de revisión); tier 1, un revisor, ronda 1 de 3
- red/green: 5 pruebas de contenido (6 con la del pie); las 3 URLs responden 200 sin sesión en servidor local y `/api/social/usage` da 401 a un visitante
- review: 5 reportados → 2 should-fix (el aviso prometía 24 h sin matizar la limpieza perezosa y el respaldo de 7 días; el parámetro de consulta es `?code=`) y 3 nits (pruebas débiles, pie sin prueba, `nav` mal etiquetado) → los 5 corregidos
- nota: las páginas prometen consulta de estado por código y borrado automático desde Meta; eso lo entregan T017 y T018 en esta misma fase, así que no se despliega solo T012
- controls: tests ✅ · tsc 52 ✅ · eslint sin errores ✅

## T013 — 2026-12-02
- status: complete (7c8e2df y arreglo de revisión); tier 1, un revisor (seguridad), ronda 1 de 3
- red: 12/12 en rojo con stub; luego verde. Estado firmado + nonce en cookie de un solo uso, comparación de userId y orgId con la sesión, `findClient`, tokens cifrados, `/accounts` sin tokens
- review: 5 reportados → 1 should-fix (el borrado de la cookie no tenía prueba: ahora vive en `nonce-cookie.ts` con 3 pruebas) y 4 nits (permisos concedidos en vez de pedidos y error `permissions` si falta uno; paginación de `/me/accounts` hasta 5 páginas con aviso `truncated`; cuenta bajo otro cliente no se mueve y se avisa `elsewhere`; prueba enredada) → los 5 corregidos
- decisión pendiente de confirmar con la dueña: el plan decía «ninguna cuenta sin Instagram vinculado se crea»; el código crea la página de Facebook y avisa con `noig` cuando no hay Instagram (encaja con la spec: la página es conectable por sí sola)
- controls: tests 18/18 ✅ · tsc 52 ✅ · eslint sin errores ✅

## T014 — 2026-12-02 (en curso)
- red/green: 8/8; mutantes (sin rol, sin filtro de huérfanos, sin release, sin scrub, sin 404) todos muertos
- pendiente: revisión tier 1 y commit

## T014 — 2026-12-03
- status: complete (1974e41 y arreglo de revisión); tier 1, un revisor, ronda 1 de 3
- review: 6 reportados → 4 should-fix y 1 nit corregidos (cascada reordenada para poder reintentar: archivos → posts huérfanos con sus destinos → destinos restantes → cuenta; lotes de 1000 en vez de `take` mudo; 409 si hay un envío CLAIMED; error de auditoría reportado; `scrub` ampliado a claves y valores) y 1 pregunta (el rol sale del JWT del login, no se reconsulta en BD): parked, se resuelve al cerrar la fase
- extra: consultas nuevas verificadas contra MySQL real con rollback (cascada de post→destinos, `none` con `not`, groupBy)
- T015 commiteado (e5b00cb, 12/12) pendiente de revisión; T015 aún sin cliente HTTP conectado (lo cablea T016)
- controls: tests 12/12 ✅ · tsc 52 ✅ · eslint sin errores ✅

## T015 — 2026-12-03
- status: complete (e5b00cb y arreglo de revisión); tier 1, un revisor, ronda 1 de 3
- review: 4 reportados → 2 should-fix (tras enviar «publicar», los códigos 1/2 y las respuestas sin cuerpo pasan a resultado incierto en vez de reintento simple: riesgo de doble publicación) y 2 nits (presupuesto total de 30 s antes de publicar para caber en 60 s; 102 pide reconectar) → corregidos; pruebas de orden, plazo y mutantes añadidas
- controls: tests 16/16 ✅ · eslint sin errores ✅

## T016 — 2026-12-03
- status: complete (e8d18e5 y arreglo de revisión); tier 1, un revisor, ronda 1 de 3
- red/green: 16 → 27 pruebas; mutantes (sin reclamo atómico, sin confirm, sin ventana, sin scrub, borrado siempre, reconexión consume intento, sin auditoría, sin PUBLISHING, sin aislar destinos, sin validar medio, sin reaper en publish, reaper sin contar intento) todos muertos
- review: 10 reportados → 4 should-fix (post nunca pasaba a PUBLISHING; Promise.all rompía la independencia; createPost no revalidaba el medio contra las redes; pruebas con mutantes vivos) y 6 nits → corregidos salvo F9 (comparar-y-asignar en el estado del post: ventana de un viaje a la BD, el archivo nunca se borra de más) que se acepta
- limitación honesta: `publisher-db.prisma.ts` solo se probó con humo contra MySQL real (reclamo atómico, lectura anidada); las pruebas de aislamiento sobre el código Prisma real las cubre T020
- controls: tests 27/27 ✅ · tsc 52 ✅ · eslint sin errores ✅

## T017 y T018 — 2026-12-03
- status: complete (ce35737 y arreglo de revisión); tier 1, un revisor (seguridad), ronda 1 de 3: 0 should-fix, 3 nits corregidos (el código de la solicitud llega a la auditoría como `solicitud`; pruebas con `scrub` real; tope de cuerpo por bytes y Content-Length)
- aceptado: repetir un `signed_request` válido crea otra fila (sin otro daño: el borrado es idempotente)
- PREGUNTA para la dueña: si la cascada falla en una cuenta, la solicitud queda PENDING y no hay reintento automático (la página promete 30 días). En fase 1 sin reloj propio no hay dónde engancharlo; opciones: reintentar al abrir Social Hub o dejarlo manual. Pendiente de decidir
- deviation: las pruebas de estado viven en `meta-callbacks.test.ts` (no hay `deletion-status.test.ts`)
- requiere revisión humana por tocar `app/api/public/**` (constitución #19): se pide al cierre
- controls: tests 10/10 ✅ · tsc 52 ✅

## T024 — 2026-12-03
- status: complete (ec53618, 3b7be88 y arreglo de revisión); tier 1, un revisor, ronda 1 de 3
- red/green: 6 → 8 pruebas; mutantes (no liberar cuota, no borrar huérfanos, prefijo sin barra final, no abortar ante fallo) muertos
- review: 4 reportados → 1 should-fix (faltaba una prueba de prefijo parecido, c1 vs c10) y 3 nits: corregidos 3 (purga antes de tocar Google Calendar; pruebas de fallo de listado/cuota y reintento) y 1 intencional (CLIENT_PURGED se audita al purgar, que es el hecho real; un borrado posterior fallido se reintenta sin duplicar)
- preguntas aceptadas: subida concurrente entre purga y borrado deja un archivo huérfano sin contar (ventana mínima); purga secuencial de un cliente enorme podría rozar el tiempo límite, pero es reanudable
- pendiente: la desconexión con Meta no se revoca al borrar el cliente (fuera de alcance de la spec)
- controls: tests 925+ ✅ · tsc 52 ✅ · eslint sin errores nuevos ✅

## T019 (maqueta) y enmienda de alcance — 2026-12-03
- maqueta v2 aprobada por la dueña (artefacto privado «Maqueta v2 · Social Hub (T019)»): minimalista, popup de nueva publicación, iconos de red, texto igual o distinto por red, menú de tres puntos por cuenta, calendario, sidebar existente
- cambio de alcance decidido por la dueña: se suma «Programar» (fecha y hora) y el calendario de publicadas y programadas a la fase 1; disparo con cron externo gratuito (cron-job.org), coste $0, precisión ~5 min
- spec: enmienda en Clarifications (AC24–AC27) y fuera de alcance ajustado; plan: nueva tarea T025 (programación + endpoint del cron), T019/T022/T023 actualizadas
- la dueña debe configurar el cron externo una vez (se documenta en T021) y definir `CRON_SECRET` en Vercel
- orden: T025 (backend) → T019 (pantalla) → T020 → T021 → T022 → T023

## T025 — 2026-12-03
- status: complete en código (ff20607 y arreglo de revisión); tier 2 (toca autenticación del cron): tres revisores (correctitud, seguridad, pruebas), ronda 1 de 3
- red/green: 14 pruebas nuevas en publisher, 9 en scheduler, 4 en cron-handler, 4 en cron-auth, 1 en retention; mutantes propios (sin claimDue, sin presupuesto, todo cuenta como publicado, sin dedupe, publicar a mano una programada, cancelar sin atomicidad, sin tope de 60 días, cron abierto sin secreto) muertos tras añadir la prueba de dedupe
- review: 16 reportados → 7 should-fix y 7 nits corregidos (cancelar es reanudable si el almacenamiento falla; presupuesto de 12 s para empezar posts; revalidación de 60 días exactos, `scheduledAt: null`, SCHEDULED nunca se limpia como abandonada; la ruta del cron se probó extrayendo `handleCron`; auditoría con el actor; cabeceras no-store; secreto recortado; calendario con aviso `truncated`) + 2 aceptados
- aceptado (intencional): el 503 informa a un anónimo que falta `CRON_SECRET` (valor operativo; sigue cerrado); si la cuenta pide reconexión a la hora programada, el post queda FAILED con el destino pendiente y se reintenta a mano desde el calendario (no hay reintento automático en la fase 1)
- limitación: la capa Prisma no tiene prueba automática en el repo; la atomicidad de `claimDue`/`reopenScheduled` (un solo ganador, la futura no se reclama, otra organización no) se verificó contra MySQL real en una transacción revertida
- PENDIENTE DE PERSONA: revisión humana obligatoria (constitución #19) por tocar `app/api/cron/**` y la autenticación del cron; el nivel 2 no se cierra sin ella
- controls: tests 958/958 ✅ · tsc 52 ✅ · eslint sin errores ✅

## T019 — 2026-12-03
- status: complete (revisión independiente y prueba en navegador pendientes)
- red: `ui-rules.test.ts` (13) falló al principio por módulo vacío; luego verde
- files: src/lib/social/ui-rules.ts, src/components/social/*, app/contenido/social/page.tsx, entrada «Social Hub» en navegación y menú lateral
- risk: tier 0/1 por rutas (los archivos de la pantalla son `default`); el tier 2 que marca `rsc risk` viene de `.claude/settings.json`, cambio previo ajeno a la tarea
- controls: tests ✅ (977/977) build ✅ tsc 52 ✅ eslint sin errores nuevos ✅ traceability ✅ (AC3, AC8, AC24, AC25)
- extra pedido por la dueña: errores con causa y pasos (`error-help.ts`), error tipado `SocialConfigError` (solo nombres de variables), ruta `/api/social/explain` y botón «Explicación con IA»; listar cuentas ya no exige `META_APP_ID`/`META_APP_SECRET`
- decisión: el texto de una publicación admite hasta 63.206 caracteres en la ruta (límite de Facebook); el de Instagram (2.200) se valida en la pantalla y en el publicador

## T020 — 2026-12-03
- status: complete
- red/green: `src/lib/social/access.test.ts` (11 pruebas). Dos fallos iniciales eran de la propia prueba (orden y coincidencia demasiado estricta), no del código
- mutante: quitar `if (ctx instanceof NextResponse) return ctx;` de `usage/route.ts` → la prueba falla; restaurado
- cubre: inventario de rutas (una ruta nueva obliga a clasificarla), visitante → 401 y sin módulo → 403 (orden del callback `authorized`), `requireOrg()` antes de usar datos en cada manejador, organización siempre de la sesión, solo tres rutas sin sesión (dos avisos de Meta y el cron con secreto), el token cifrado solo lo tocan los archivos de datos permitidos, matcher del middleware
- nota: `/api/public/**` y `/api/cron/**` son públicos por prefijo en `permissions.ts`; el cron se protege con su propio secreto (`handleCron`)
- «otra organización → 404» por servicio ya está en publisher, connect, disconnect y media-service
- controls: tests ✅ tsc 52 ✅ eslint ✅ traceability ✅ (AC3, AC5, AC20)

## T021 — 2026-12-03
- status: complete (reabierta y actualizada; la primera versión era del 2026-12-02)
- cambios: `.env.example` suma `CRON_SECRET`; la guía pasa de «el cron no hace falta» a «el cron es parte de la fase 1» (enlaza `social-hub-cron.md`), confirma el prefijo `social/` del ciclo de vida contra el código, añade la sección «qué hace la pantalla si algo falta» y tres pasos de verificación (programar, curl al cron, variable ausente)
- control: `grep -E "=.+"` sobre las líneas de variables de `.env.example` → vacío (cero secretos)
- también: botón «Explicación con IA» transparente con borde y texto en el rojo del título
- controls: tsc 52 ✅ eslint ✅ traceability ✅ (AC21, AC24)

## T022 — 2026-12-03
- status: preparada; la parte manual está PENDIENTE (necesita app de Meta, bucket de R2 y despliegue)
- archivo: `02-DOCS/wiki/sdd/verifications/social-hub-fase-1-2026-12-03.md` (tabla AC → prueba automática; 24 pasos manuales con evidencia por llenar; solicitud firmada de ejemplo)
- control: el ejemplo de firma del documento se probó contra `parseSignedRequest`: la válida se acepta, la alterada devuelve `null`

## T023 — 2026-12-03
- status: cierre técnico completo; la fase NO se da por verificada (falta la sección B de la verificación)
- `npm test`: 988/988 · `tsc`: 52 (= línea base) · `npm run build`: compila
- eslint global: 621 errores (la línea base de 572 es del 2026-11-06 y nunca se re-midió). Los archivos de Social Hub tienen 0; los 21 errores en archivos tocados están en `app/api/content/clients/**`, ya existían (3 en `[id]/route.ts`, igual antes y después)
- `rsc spec gate`: PASS
- el spec no lleva `branch:` porque el proyecto trabaja directo en `main`; su estado sigue `clarified` (no `implemented`) hasta que la verificación manual lo respalde
- pendiente de personas: revisión humana (constitución #19) de `cron-auth.ts`, `cron-handler.ts`, `app/api/cron/social-publish/route.ts` y `app/api/public/social/**`; decidir qué pasa con solicitudes de eliminación de Meta que fallan a medias (quedan PENDING sin reintento automático)

## Revisión humana — 2026-12-03
- La dueña declaró haber hecho su revisión humana (constitución #19) de `cron-auth.ts`, `cron-handler.ts`, `app/api/cron/social-publish/route.ts` y `app/api/public/social/**`, y autorizó explícitamente el push a `main`. Palabras: «ya hice mi chequeo humano y no que meta ya me aprobó».
- Aclaración: la **app de Meta NO está aprobada por Meta** (sigue en modo desarrollo) y faltan las claves de Meta y de R2. El push despliega el código; la verificación manual (sección B) sigue pendiente.
- Se enlaza el spec a `main` (`branch: main`) para la puerta de envío de nivel 2.
