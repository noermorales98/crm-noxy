---
type: plan
title: Plan — Social Hub, fase 2
description: CÓMO se construye la fase 2 del Social Hub — formatos (carrusel, Reel, historia, video), ciclo de vida asíncrono del video, reintentos, vigilancia de acceso, reconciliación y botón en el calendario.
tags: [sdd, plan, social-hub, contenido]
timestamp: 2026-12-03T00:00:00Z
topic: sdd
slug: social-hub-fase-2
status: approved
---

# Plan — Social Hub, fase 2

> Spec: [social-hub-fase-2](../specs/social-hub-fase-2.md) (aprobado por la dueña el 2026-12-03) · Plan base: [fase 1](social-hub-fase-1.md) · Constitución: [constitution](../constitution.md)
> Riesgo (`rsc risk` sobre las rutas previstas): **tier 1** en todos los grupos, un revisor por tarea; `implement` lo recalcula sobre el diff real y ese valor manda. Aun así hay tres puntos delicados que se revisan con cuidado: la migración, el cron y la detección de resultado incierto.

## 0. Global constraints (valores literales, obligatorios en cada tarea)
- Todo lo del §0 de la fase 1 sigue vigente: dominio `https://www.noxthy.co`, tope 8 GB y avisos 70/85/95 %, tokens AES-256-GCM con `TOKEN_ENC_KEY` que nunca salen, `organizationId` en toda fila y consulta, módulo `content`, desconectar solo `OWNER`/`ADMIN`, zod en toda entrada, errores con `jsonFromUnknownError`/`socialError`, auditoría sin tokens ni texto de publicaciones.
- Intentos máximos por destino: **3**, con espera de **5 min, 30 min y 2 h** antes del 2.º, 3.º intento (la ventana de 7 días de la fase 1 sigue siendo el techo). Un destino con `outcomeUnknown` **nunca** se reintenta solo.
- El video se borra **apenas todos los destinos terminan** (publicado, o fallo sin reintento posible) y **nunca antes** de que la red termine de procesarlo.
- El archivo debe seguir siendo público en `R2_PUBLIC_BASE_URL` mientras la red lo necesite (Meta lo descarga desde esa URL): `video_url` y `file_url` exigen un servidor público.
- Consulta del estado de un contenedor/video: en cada llamada del cron (cada 5 min). Un destino «Procesando» se da por fallado a los **30 min** sin terminar (los contenedores de Instagram caducan a las 24 h; no tiene sentido esperar más).
- Un video «Procesando» sin respuesta de la red por problemas transitorios al consultar no cuenta como fallo: solo se reintenta la consulta.
- Pasos diarios (acceso y reconciliación): se disparan **desde el mismo cron de 5 min**, con una marca en base de datos que impide repetirlos antes de 24 h. No se añade ningún trabajo nuevo en cron-job.org.
- Presupuesto de una llamada del cron: 12 s para empezar trabajo nuevo, 60 s de tope de la función. El video **nunca** se espera dentro de una petición.
- Migraciones: `prisma/sql/social-hub-fase-2.up.sql` y `.down.sql`, **sin aplicar sin el OK de la dueña**; ningún push que use columnas nuevas antes de aplicarla (constitución #15).
- Estados nuevos en columnas de texto (no enum): destino `PROCESSING`; publicación `PROCESSING`. Sin migración de tipos.

## 1. Context & constraints
- La fase 1 ya dejó columnas pensadas para esto: `SocialPostTarget.containerId`, `nextCheckAt`, `mediaType`, `attempts`, `outcomeUnknown`; `SocialMedia.kind`, `sortOrder`; `SocialPost.contentItemId`, `scheduledAt`. Por eso la migración es chica.
- `Scheduler.runDue` ya reclama de forma atómica, tiene presupuesto de 12 s y reanuda publicaciones atascadas; se **extiende**, no se reescribe.
- `mediaDeletable` (regla pura) ya decide el borrado; hoy no conoce `PROCESSING`.
- `MetaProvider.instagram()` hoy **espera** el contenedor hasta 20 s dentro de la petición; eso sirve para imagen y no sirve para video.
- Falta `R2_PUBLIC_BASE_URL` en Vercel y `media.noxthy.co` aún no resuelve (ver §7, riesgo R1).

### Hallazgos de la documentación oficial de Meta (leída el 2026-12-03)
Cada dato, con su página. «No dice» significa que la página no lo afirma.

| Tema | Lo que dice la documentación | Fuente |
| --- | --- | --- |
| Carrusel de Instagram | **hasta 20** elementos (imágenes, videos o mezcla); mínimo: no dice; no admite Reels; las hijas no llevan caption | `instagram-platform/content-publishing`, `ig-user/media` |
| Carrusel de Facebook | no dice cuántas fotos admite la publicación con varias fotos | `pages-api/posts` |
| Reel de Instagram | MP4/MOV, H.264/HEVC, AAC, 23–60 fps, **3 s a 15 min**, **máx. 300 MB**, 9:16 recomendado (0,01:1 a 10:1), ancho máx. 1920 | `ig-user/media` |
| Historia de Instagram | video MP4/MOV, **3–60 s, máx. 100 MB**; imagen JPEG **≤ 8 MB**; sin caption; caduca a las 24 h; el tipo de cuenta no lo dice | `ig-user/media` |
| Reel de Facebook | MP4, 9:16, mín. 540×960, 24–60 fps, **3 a 90 s**; tamaño: no dice; 30 reels por 24 h | `video-api/guides/reels-publishing` |
| Historia de Facebook | foto ≤ 10 MB; video ≤ 60 s; endpoints `photo_stories` y `video_stories` | `page-stories-api` |
| Video normal de Facebook | `POST /{page}/videos` con `file_url`; límites de tamaño y duración: no dice | `page/videos` |
| Estado de un contenedor (Instagram) | `IN_PROGRESS`, `FINISHED`, `ERROR`, `EXPIRED`, `PUBLISHED`; Meta recomienda consultar **1 vez por minuto, máximo 5 min**; caduca a las 24 h | `content-publishing` |
| Límite de publicaciones de Instagram | **las páginas se contradicen**: 100, 50 o 400 según la página | `content-publishing`, `content_publishing_limit`, `ig-user/media` |
| Vigencia del acceso | token largo ≈ **60 días**; un token de página derivado de uno largo «no tiene fecha de vencimiento» salvo ciertas condiciones (la página que las lista no existe); **no hay endpoint para renovar sin que la persona vuelva a entrar**; `debug_token` informa `is_valid`, `expires_at`, `data_access_expires_at` | `access-tokens/get-long-lived`, `debug_token` |

## 2. Decisiones de diseño (las que importan)
1. **Máquina de estados por destino, resuelta entre llamadas del cron.** Un destino pasa `PENDING → CLAIMED → PROCESSING → PUBLISHED`, o a `FAILED`. «Enviar el video a Meta» y «preguntar si ya terminó» son **pasos separados**; entre ellos el destino queda en `PROCESSING` con `nextCheckAt`. Cada llamada del cron reclama de forma atómica los destinos cuya hora llegó (`UPDATE … WHERE nextCheckAt <= now AND claimToken IS NULL`), así dos llamadas simultáneas no duplican.
   - *Alternativa descartada:* esperar el video dentro de la petición (no cabe en 60 s) o usar colas externas (costo y complejidad).
2. **Un solo reloj.** El mismo cron de 5 min hace: publicar lo vencido (fase 1) → consultar destinos `PROCESSING` → reintentar destinos con espera cumplida → y, si pasaron 24 h desde la marca, el chequeo de acceso y la reconciliación. *Trade-off:* los pasos diarios dependen de que el cron corra; si se cae un día, se hacen al volver. *Alternativa:* un segundo trabajo diario en cron-job.org, que añade un paso manual y otro secreto.
3. **Reintento = misma máquina.** Un fallo transitorio se escribe como `FAILED` con `nextCheckAt = ahora + espera(intento)`; la regla pura `nextRetry()` decide la espera y si ya no hay más. Lo incierto (`outcomeUnknown`) y los errores permanentes no tienen `nextCheckAt`.
4. **Acceso: detectar, no renovar.** Como la documentación no ofrece renovación sin intervención, el contrato queda en «detectar y pedir reconectar». El chequeo usa `debug_token` con el token de la **app** (no el del usuario), de modo que no gasta el acceso de la cuenta. Avisa también 7 días antes de que venza el acceso a datos (`data_access_expires_at`).
5. **Video de Instagram = Reel.** La documentación ya no describe un «video de feed» distinto de Reel; «Video» en Instagram se publica como Reel con `share_to_feed=true`. En Facebook sí hay tres: video normal (`/videos`), Reel (`/video_reels`) e historia (`/video_stories`).
6. **Validación del video.** El navegador lee duración y dimensiones del archivo y las manda; el servidor **verifica el tamaño real** (`HEAD`) y el tipo (cabecera del archivo, con `getRange`), y deja que Meta rechace lo demás, traduciendo su error a un motivo claro. *Alternativa descartada:* analizar el MP4 completo en el servidor (más código, más riesgo, poco beneficio).
7. **Historias: sin rechazo previo por tipo de cuenta.** La documentación no dice qué cuentas pueden publicar historias, así que no se rechaza antes; se envía y se traduce el error de Meta. *(Cambia una suposición del spec; ver §7, decisión D2.)*

## 3. Arquitectura
```text
Cron externo (5 min) ─► /api/cron/social-publish ─► Tick
                                                     ├─ publicar vencidas      (fase 1)
                                                     ├─ consultar PROCESSING    ─► MetaProvider.checkVideo ─► Reaper (borra video al terminar todo)
                                                     ├─ reintentar con espera cumplida ─► Publisher.runTarget
                                                     └─ si pasaron 24 h: AccessCheck (debug_token) · Reconcile (R2 ↔ BD)   [marca SocialJobRun]

Navegador ─ presign/confirm (N archivos) ─► R2 ◄─ PUT directo
          ─ /api/social/posts (tipo: POST|REEL|STORY, varios medios) ─► Publisher
Calendario ─ «Publicar en redes» ─► ventana con texto de la pieza ─► post.contentItemId ─► al completar: ContentItem.publishStatus = "subido"
```
Componentes nuevos o cambiados (`src/lib/social/`):
- **`rules/format.ts`** (pura): qué formatos admite cada red; carrusel (mínimo 2, máximo configurable); video por red (duración, tamaño, tipo); historia. Devuelve motivo claro por archivo.
- **`rules/retry.ts`** (pura): `nextRetry(attempts, outcomeUnknown, now) → {at}|{final}`; espera 5 min / 30 min / 2 h.
- **`rules/retention.ts`** (cambia): `mediaDeletable` trata `PROCESSING` y `CLAIMED` como «no terminó».
- **`providers/meta.ts`** (cambia): se parte en `startImage/startCarousel/startVideo` (crean contenedor y devuelven `containerId` sin esperar) y `checkContainer(containerId)` → `IN_PROGRESS | READY | ERROR`, y `finish(...)` (publicar y pedir enlace). Imagen sigue con su espera corta de la fase 1.
- **`publisher.ts`** (cambia): `runTarget` guarda `containerId` + `PROCESSING` + `nextCheckAt`; nuevo `continueTarget` que consulta y termina.
- **`tick.ts`** (nuevo): orquesta un ciclo del cron, con presupuesto; reemplaza el cuerpo de `Scheduler.runDue` sin cambiar su contrato externo (`{due, published, failed, remaining}` se amplía con `processing`, `retried`).
- **`access-check.ts`** y **`reconcile.ts`** (nuevos): servicios con dependencias inyectadas.
- **`calendar-link.ts`** (nuevo): lo que ocurre con la pieza al completar.

## 4. Interfaces y contratos
```text
validateFormat({kind: IMAGE|CAROUSEL|REEL|STORY|VIDEO, files: [{contentType, bytes, width?, height?, durationSec?}]}, networks) -> {ok}|{ok:false, fileIndex?, code, message}
nextRetry(attempts: number, outcomeUnknown: boolean, now: Date) -> {final:false, at: Date} | {final:true}
mediaDeletable(post, now)  // ahora: false si algún destino es PENDING|CLAIMED|PROCESSING o FAILED con reintento posible
MetaProvider.start(target, media[]) -> {ok:true, containerId, immediate?: StepResult} | StepFail
MetaProvider.check(target, containerId) -> {state:'IN_PROGRESS'}|{state:'READY'}|{state:'ERROR', reason}|StepFail
MetaProvider.finish(target, containerId) -> StepResult          // publicar y pedir el enlace
AccessCheck.run(now) -> {checked, flagged}                      // idempotente: no repite aviso
Reconcile.run(now) -> {deleted, freedBytes}                     // idempotente
SocialJobRun(name unique, lastRunAt)                            // marca para pasos diarios
POST /api/social/posts  { clientId, caption, kind, mediaIds: string[] (1–N), accounts[], scheduledAt?, contentItemId? }
```
Rutas nuevas: ninguna pública. `/api/social/**` ya exige módulo `content`; solo cambia el cuerpo de `posts`.

## 5. Datos (migración `social-hub-fase-2`, aditiva)
- `SocialPost.kind VARCHAR(16) DEFAULT 'POST'` (POST | REEL | STORY).
- `SocialAccount.tokenCheckedAt DATETIME NULL`, `tokenExpiresAt DATETIME NULL`, `reconnectNotifiedAt DATETIME NULL`.
- Tabla `SocialJobRun(id, name UNIQUE, lastRunAt)`.
- Sin cambios en `SocialPostTarget`/`SocialMedia` (ya tienen lo necesario).
- `down.sql` quita lo anterior. Se escribe y se prueba contra una copia; **no se aplica sin el OK de la dueña**.

## 6. Estrategia de pruebas (por criterio de aceptación)
Numeración de los 15 criterios del spec, en el orden en que están escritos.

| AC | Qué prueba | Nivel | Qué se simula |
| --- | --- | --- | --- |
| 1, 2 | carrusel válido y rechazo de 1 y de más del máximo antes de subir | unitaria (`rules/format`) + servicio de medios | almacenamiento en memoria |
| 3 | Reel: queda `PROCESSING` y luego `PUBLISHED` con enlace | integración con Meta simulado | `GraphHttp` con respuestas guionadas |
| 4 | el archivo existe mientras procesa y no existe al terminar; el espacio baja | integración | almacenamiento en memoria (inspeccionable) |
| 5, 6 | borrar al terminar el último destino; **no** borrar si queda uno con reintento | unitaria (`mediaDeletable`) + **mutante** que quita la condición | — |
| 7 | historia: error de Meta traducido a motivo claro (sin rechazo previo, ver §2.7) | unitaria del proveedor | respuesta de error de Meta |
| 8 | reintento tras la espera y «Falló» + aviso al 3.º intento | unitaria (`rules/retry`) + integración con reloj falso | reloj inyectado |
| 9 | lo incierto no se reintenta; **mutante** | unitaria | — |
| 10 | dos llamadas simultáneas → una sola publicación por destino | integración | BD en memoria con reclamo atómico |
| 11 | acceso vencido → «Reconectar», notificación, correo; segunda pasada no repite | integración | `debug_token` simulado, correo simulado |
| 12 | huérfano > 24 h se borra; el de una publicación vigente no; auditoría | integración | listado de almacenamiento simulado |
| 13, 14 | ventana con texto de la pieza; completo → «subido»; parcial → sin cambio | servicio + prueba de componente | BD en memoria |
| 15 | sin sesión o sin módulo `content` → 401/403 en cada ruta tocada | contrato (`access.test.ts` ampliado) | — |

Además: la verificación manual con cuentas reales queda registrada como pendiente, igual que en la fase 1 (spec §Cómo lo demuestra).

## 7. Riesgos y puntos abiertos
- **R1 (resuelto el 2026-12-03).** `media.noxthy.co` ya sirve archivos públicos (200 con el agente de Meta) y `R2_PUBLIC_BASE_URL` está en Vercel. Antes no estaban: Sin una URL pública Meta no puede descargar nada, y hoy ni siquiera se puede firmar una subida. *Retiro:* conectar el dominio personalizado al bucket (Cloudflare › R2 › Settings › Custom Domains) y poner la variable. Es un paso de la dueña, anterior a la verificación real.
- **R2 (medio).** Meta no dice cuánto tarda en descargar la URL ni si reintenta. *Mitigación:* el archivo se conserva hasta que termine y los fallos de descarga se traducen a un motivo y a un reintento.
- **R3 (medio).** Las páginas de Meta se contradicen en el límite diario de publicaciones (100/50/400). *Mitigación:* no se precalcula; el error de Meta por límite ya se clasifica como reintento con espera (fase 1, código 4/17/32/613). Se revisa al probar con cuentas reales.
- **R4 (medio).** Publicación con varias fotos en Facebook: la documentación leída no la describe. *Mitigación:* se implementa con fotos no publicadas + `attached_media` (técnica conocida) y se marca como «a verificar con cuenta real»; el contrato del spec no cambia.
- **R5 (bajo).** `facebookexternalhit` debe poder leer la URL: el bucket no debe bloquearlo con `robots.txt`. Se documenta en la guía.
- **R6 (medio).** El acceso de página puede dejar de valer «bajo ciertas condiciones» que la documentación no lista. *Mitigación:* el chequeo diario existe justo para eso.

### Decisiones de la dueña (2026-12-03: aceptó las tres recomendaciones)
- **D1 — Máximo del carrusel (decidido: 10).** Instagram dice **20**; Facebook no dice. El spec decía 10. *Recomendación:* **10** (el límite de la propia app de Instagram, y seguro en Facebook), guardado en una sola constante para subirlo después sin tocar nada más. *Efecto en el spec:* el criterio «11 imágenes se rechazan» queda tal cual.
- **D2 — Historias (decidido: sin rechazo previo).** La documentación no dice qué cuentas pueden publicarlas. *Recomendación:* no rechazar de antemano y mostrar el motivo que dé Meta. *Efecto:* el spec decía «solo empresa»; se vuelve «lo que Meta permita».
- **D3 — Espera máxima de un video procesando (decidido: 30 min):** *recomendación* 30 min (Meta recomienda consultar máximo 5 min; los contenedores caducan a las 24 h).

## 8. Orden y dependencias
Reglas puras → migración → proveedor → publicador/estado → tick/cron → servicios diarios → rutas → **maqueta aprobada** → UI → calendario → documentación y verificación.

## Tasks
<!-- generated by tasks on 2026-12-03; IDs are stable, do not renumber -->
Riesgo = pronóstico de `rsc risk` por rutas; `implement` lo recalcula sobre el diff real.

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T101 | [P] | Reglas puras de formato por red (carrusel, Reel, historia, video) y constante del máximo | `node --test src/lib/social/rules/format.test.ts` verde: carrusel 2…máx ok, 1 y máx+1 rechazados con índice y motivo; Reel/historia/video por red | — | AC1, AC2 | 1 |
| T102 | [P] | Regla pura de reintentos: espera 5 min/30 min/2 h, tope 3, lo incierto nunca | `node --test src/lib/social/rules/retry.test.ts` verde + mutante (quitar la condición de incierto) hace fallar la prueba | — | AC8, AC9 | 1 |
| T103 |  | `mediaDeletable` conoce `PROCESSING`/`CLAIMED`; mutantes del borrado | `node --test src/lib/social/rules/retention.test.ts` verde; mutante «borrar con un destino reintentable» y mutante «no borrar al terminar todo» fallan | — | AC4, AC5, AC6 | 1 |
| T104 | [P] | Migración SQL fase 2 (`up`/`down`) y `schema.prisma` (sin aplicar) | `npx prisma validate` y `npx prisma generate` verdes; `up` y `down` aplican en copia local; **sin aplicar en producción** | — | AC8, AC11 | 1 |
| T105 |  | `MetaProvider`: carrusel de Instagram y publicación con varias fotos de Facebook | `node --test src/lib/social/providers/meta.test.ts` (casos nuevos): orden de hijas, un solo `media_publish`, hija fallida → error claro | T101 | AC1 | 1 |
| T106 |  | `MetaProvider`: `start/check/finish` para video (Reel y historia de Instagram; video, Reel e historia de Facebook) sin esperar dentro de la petición | pruebas con `GraphHttp` guionado: `start` devuelve `containerId` sin dormir; `check` mapea `IN_PROGRESS/READY/ERROR/EXPIRED`; error de historia → motivo claro | T105 | AC3, AC7 | 1 |
| T107 |  | `Publisher`: estado `PROCESSING` con `nextCheckAt`, `continueTarget`, reintento con espera, borrado del video al terminar todo | `node --test src/lib/social/publisher.test.ts` (nuevos): AC3, AC4, AC5, AC6, AC8, AC9 verdes; al agotar los 3 intentos queda «Falló» con el motivo y se crea **una** notificación (no se repite) | T102, T103, T106 | AC3–AC6, AC8, AC9 | 1 |
| T108 |  | `Tick` y cron: consultar procesando + reintentos + publicar vencidas; reclamo atómico entre llamadas | prueba de dos llamadas simultáneas → una publicación por destino; `cron-handler.test.ts` verde | T107 | AC10 | 1 |
| T109 | [P] | Servicio de medios: varios archivos (carrusel) y video (tamaño real por `HEAD`, tipo por cabecera) | `node --test src/lib/social/media-service.test.ts` (nuevos): rechazo antes de subir señalando cuál | T101 | AC1, AC2 | 1 |
| T110 |  | `AccessCheck` diario con `debug_token`, notificación, correo y sin repetir | `node --test src/lib/social/access-check.test.ts`: vencido → `RECONNECT_NEEDED`, 1 aviso, segunda pasada sin aviso | T104 | AC11 | 1 |
| T111 |  | `Reconcile` diario (huérfanos > 24 h, corrige uso, auditoría) y marca `SocialJobRun` desde el cron | `node --test src/lib/social/reconcile.test.ts`: borra huérfano viejo, conserva el vigente, audita | T104, T108 | AC12 | 1 |
| T112 |  | Rutas: `posts` acepta `kind`, `mediaIds[]`, `contentItemId`; presign/confirm por archivo; zod | `node --test src/lib/social/access.test.ts` ampliado verde (sesión y módulo `content` en cada ruta tocada) | T107, T109 | AC15 | 1 |
| T113 |  | Vínculo con el calendario: al completar → `publishStatus="subido"` + `uploadedAt`; parcial no cambia | `node --test src/lib/social/calendar-link.test.ts` verde | T107, T112 | AC13, AC14 | 1 |
| T114 |  | **Maqueta** de la ventana de video/carrusel/historia, estado «Procesando», aviso «Reconectar» y botón «Publicar en redes» — aprobada por la dueña | la dueña la ve y la aprueba; sin código de UI antes | T101 | AC3, AC11, AC13 | 0 |
| T115 |  | UI: ventana de publicación con tipo (Publicación/Reel/Historia), varias imágenes, video con progreso; estado «Procesando»; «Reconectar» | `npm test` verde, `npx tsc --noEmit` = 52, eslint sin errores en `src/components/social`; revisión manual a 375 px | T112, T114 | AC1–AC3, AC11 | 1 |
| T116 | [P] | Botón «Publicar en redes» en la pieza del calendario y estado «subido» visible | prueba de componente + revisión manual; el calendario no cambia de comportamiento | T113, T114 | AC13, AC14 | 1 |
| T117 | [P] | Catálogo de ayuda de errores para los casos nuevos (video rechazado, acceso vencido, procesando demasiado) | `node --test src/lib/social/error-help.test.ts` ampliado verde | — | AC3, AC11 | 0 |
| T118 |  | Guía, `.env.example`, archivo de verificación de la fase 2 y decisiones | los documentos existen, enlazados en `index.md`; verificación manual marcada pendiente | T116 | todos | 0 |
| T119 |  | Cierre: todo verde + verify | `npm test` verde, `tsc` = 52, eslint sin errores nuevos, `rsc spec gate` y `scripts/verify.sh` | todas | todos | — |

**Interfaces (tareas con contrato entre sí)**

**T106 — Interfaces**
- Consumes: `GraphHttp`, `PublishTarget`, `StepResult` de `providers/meta.ts`; reglas de `rules/format.ts` (T101).
- Produces: `start(target, media[]) -> {ok:true, containerId} | StepFail`; `check(target, containerId) -> {state:'IN_PROGRESS'|'READY'|'ERROR', reason?}`; `finish(target, containerId) -> StepResult`.

**T107 — Interfaces**
- Consumes: `nextRetry(attempts, outcomeUnknown, now)` (T102), `mediaDeletable(post, now)` (T103), `MetaProvider.start/check/finish` (T106), `PublisherDb`.
- Produces: `Publisher.continueTarget(orgId, targetId) -> Result`; destino en `PROCESSING` con `containerId` y `nextCheckAt`; el borrado del video cuando `mediaDeletable` da verdadero.

**T108 — Interfaces**
- Consumes: `Publisher.publish/continueTarget` (T107), `SchedulerDb.claimDue`.
- Produces: `Tick.run() -> {due, published, failed, processing, retried, remaining}`; cada destino reclamado por una sola llamada.

## Review Workload Forecast

| Dimension | Forecast | Why |
| --- | --- | --- |
| Líneas cambiadas | 2 000–2 800 | reglas, proveedor, publicador, dos servicios diarios, rutas, UI y pruebas |
| Archivos / áreas | ~35: `rules/`, `providers/`, `publisher`, `tick`, `access-check`, `reconcile`, SQL, rutas, 3 componentes, docs | |
| Riesgo | tier 1 pronosticado en todas; `implement` recalcula | migración, cron y «resultado incierto» se revisan con cuidado aunque el pronóstico sea 1 |
| Entrega sugerida | **autochain** en tres tandas: (A) T101–T108, (B) T109–T113 + T117, (C) T114–T118 | cada tanda deja `main` desplegable; la migración (T104) no se aplica hasta tu OK |
