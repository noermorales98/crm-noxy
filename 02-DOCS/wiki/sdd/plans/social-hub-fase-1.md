---
type: plan
title: Plan — Social Hub, fase 1
description: CÓMO se construye la fase 1 del Social Hub — componentes, contratos, datos, pruebas, orden y riesgos.
tags: [sdd, plan, social-hub, contenido]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: social-hub-fase-1
status: approved
---

# Plan — Social Hub, fase 1

> Spec: [social-hub-fase-1](../specs/social-hub-fase-1.md) (clarified) · Constitución: [constitution](../constitution.md)
> Riesgo (`rsc risk`): **tier 2** — tokens de terceros, migraciones de esquema, rutas públicas y permisos. Exige panel de tres refutadores y aprobación humana antes de integrar.

## 0. Global constraints (valores literales, obligatorios en cada tarea)
- Dominio fijo: `https://www.noxthy.co` (`NEXT_PUBLIC_BASE_URL`). Callbacks: `/api/social/callback/meta`.
- Contacto: `info@noxy.digital` (variable `CONTACT_EMAIL`) y WhatsApp `+52 998 172 5547`. Responsable: Noxy Digital Studio, Cancún, Quintana Roo, México.
- Tope de espacio: `R2_MAX_BYTES=8589934592` (8 GB); límite duro del proveedor 10 GB. Umbrales de aviso: **70, 85, 95 %**.
- Limpieza perezosa de subidas sin publicar: **24 horas**. Ventana de reintento de un target fallido: **7 días** desde su último intento (después es definitivo). Intentos máximos por target: **3**.
- Imagen Instagram: solo `image/jpeg`, ≤ 8 MB (8 388 608 B), proporción entre 4:5 (0,8) y 1,91:1, ancho ≥ 320 px, caption ≤ 2 200 caracteres. Imagen Facebook: `image/jpeg` o `image/png`, < 10 MB (10 485 760 B). Con Instagram entre los destinos rige el límite de Instagram.
- Scopes de Meta en fase 1 (solo los que se usan): `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `business_management`. (`instagram_manage_insights` se pide en la fase 3.)
- Tokens: cifrados con AES-256-GCM con la clave `TOKEN_ENC_KEY` (independiente de `AUTH_SECRET`). Nunca en respuestas JSON, logs, MCP ni auditoría.
- Todas las filas llevan `organizationId` y toda consulta filtra por él. Ids `cuid`, fechas UTC, `utf8mb4`.
- Módulo de permisos: `content`. Desconectar y borrar datos: solo `OWNER` y `ADMIN` (`canManageTeam`).
- Toda entrada externa se valida con zod (constitución #20). Ningún secreto en el repo (#17).
- Errores de API con `jsonFromUnknownError` (`src/lib/api-db.ts`), nunca stack ni mensajes de Prisma (#12). Toda `findMany` sobre tablas que crecen lleva `take` o paginación (#23). Rutas privadas exigen sesión antes de tocar datos (#11); las únicas sin sesión son las de `app/api/public/social/meta/**`, que validan la firma de Meta (#18).
- UI: tokens de `DESIGN.md` y voz de `PRODUCT.md` en español (#13); controles con teclado y foco visible, avisos con `role="status"` o `aria-live` (#21); sin scroll horizontal a 375 px (#22).
- Orden de despliegue (#15, `main` desplegable en cada commit): ningún push de código que use las tablas nuevas antes de que T002 las haya aplicado a la base.
- Auditoría: `SocialAuditLog` registra desconexión de cuenta, eliminación/desautorización de Meta, borrado de cliente con purga y envío de resultado incierto; nunca guarda tokens ni el texto de las publicaciones.
- Las migraciones se escriben como `prisma/sql/social-hub-fase-1.up.sql` y `.down.sql` y **no se aplican sin el OK de la dueña**.

## 1. Context & constraints
- El CRM es multi-organización: `ContentClient.organizationId`; las tablas nuevas siguen ese patrón (spec §Must respect).
- Todo acceso a datos pasa por el cliente único (`src/lib/db.ts`, constitución #2). El pool es de 5 conexiones por instancia; no se cambia para toda la app (spec §Non-goals).
- El middleware resuelve el acceso por prefijos (`src/lib/permissions.ts`): `/api/content` → módulo `content`, rutas no listadas → solo sesión, públicas por lista. Esto obliga a declarar las rutas nuevas (ver §2).
- Reutilizable: `src/lib/secret-box.ts` (`encryptSecret/decryptSecret` ya aceptan la clave como parámetro), `src/lib/email.ts` (`sendEmail` por SMTP), modelo `Notification`, `requireTeamManager`, la barra lateral por `crm-navigation.ts`.
- Sin código de redes ni almacenamiento externo hoy; no hay SDK de S3.

## 2. Architecture
```text
Navegador ──(1 presign)──► /api/social/media/presign ──► StorageProvider(R2) ◄─(2 PUT directo)── Navegador
   │                              │  cuota + reglas + limpieza perezosa
   ├─(3 confirm)──► /api/social/media/confirm  (HEAD + dimensiones)
   ├─(4 publish)──► /api/social/posts/[id]/publish ──► Publisher ──► MetaProvider ──► Graph API (IG, FB)
   │                                              └──► Reaper (borrado de medios)
   └─(OAuth)──────► /api/social/connect/meta ─► Meta ─► /api/social/callback/meta ─► SocialAccount
Meta ──(firma)──► /api/public/social/meta/data-deletion · /api/public/social/meta/deauthorize   [públicas, bajo app/api/public]
Público ────────► /privacidad · /terminos · /eliminacion-de-datos[?code=]            [públicas]
```
Componentes (una responsabilidad cada uno; `src/lib/social/`):
- **`rules/`** (puro): validación de imagen por red, cálculo de cuota y umbrales, regla de borrado, ventana de reintento, parseo de dimensiones. Sin red ni BD: es lo que más se prueba.
- **`StorageProvider`** (interface: `presignPut`, `head`, `getRange`, `delete`, `list`) con la implementación R2 vía API compatible con S3. Todo el módulo depende de la interface, no de R2.
- **`SocialProvider`** (interface del encargo; en fase 1 implementa `connect`, `refreshToken` (no-op documentado) y `publishStep`; `getAccountMetrics/getPostMetrics` lanzan «no implementado») con **`MetaProvider`** que sirve a Instagram y Facebook en `providers/meta.ts`.
- **`Publisher`**: recorre los targets de una publicación, reclama cada uno de forma atómica, llama al proveedor, actualiza estado y dispara el `Reaper`.
- **`Reaper`**: decide con la regla pura qué medios borrar y los borra del almacenamiento y marca `deletedAt`.
- **`QuotaService`**: suma bytes vivos, reserva al presignar, evalúa umbrales y crea aviso (notificación + correo).
- **`TokenVault`**: envuelve `secret-box` con `TOKEN_ENC_KEY`.
- **`OAuthState`**: estado firmado (HMAC con `TOKEN_ENC_KEY`, no `AUTH_SECRET`: así rotar la sesión no rompe conexiones en curso) con org, usuario, cliente, nonce y vencimiento de 10 min, más el nonce en cookie `HttpOnly` para atarlo al navegador (anti-CSRF).
- **`MetaSignedRequest`** (puro): valida `signed_request` con el secreto de la app.
- **Páginas legales** y **sección `/contenido/social`** (cuentas por cliente, espacio, composer, historial reciente).

**Decisión principal: la publicación de la fase 1 es síncrona dentro de una petición, no una máquina de estados.** Una imagen termina en segundos en ambas redes; el contenedor de Instagram de una imagen suele quedar `FINISHED` casi de inmediato. Se corre cada target en paralelo con límite de tiempo y `maxDuration` de la ruta en 60 s. Si Instagram no está `FINISHED` a los ~20 s, el target pasa a «falló: tardó demasiado, reintenta» (el reintento crea un contenedor nuevo). *Alternativa descartada:* el esquema reloj+`processing` del encargo ya en la fase 1: añade tabla de reclamación, cron y reintentos para un caso (imagen) que no los necesita; llega en la fase 2 con video, y el modelo de datos ya trae `status`, `containerId`, `attempts`, `claimToken`, `nextCheckAt` para no migrar dos veces.

**Decisión secundaria: no hay selector de páginas tras OAuth.** El cuadro de permisos de Meta ya deja elegir qué páginas y cuentas de Instagram se otorgan; el callback conecta todas las otorgadas bajo el cliente del estado. Menos pantallas y menos estado temporal que guardar.

**Decisión de acceso:** `/api/social/**` queda bajo el módulo `content` (como `/api/content`), salvo los avisos de Meta, que viven bajo `app/api/public/social/meta/**` (la carpeta exenta de sesión que exigen P11 y P18) y se autentican por firma; el callback OAuth exige sesión (es el navegador de la persona). Las páginas `/privacidad`, `/terminos` y `/eliminacion-de-datos` se agregan a las públicas por **ruta exacta** (la función actual solo admite prefijos con `/` final).

## 3. Interfaces & contracts
```text
StorageProvider
  presignPut(key, contentType, bytes, ttl=10min) -> { url, headers }
  head(key) -> { bytes, contentType } | NotFound
  getRange(key, from, to) -> Buffer
  delete(key) -> void            // idempotente: borrar lo ya borrado no falla
  list(prefix) -> [{ key, bytes }]   // para la reconciliación de la fase 2

SocialProvider (por red)
  connect(code, state) -> [DiscoveredAccount{externalId, name, network, pageToken, scopes}]
  publishStep(target, media) -> Published{externalPostId, permalink} | Failed{reason, retriable, outcomeUnknown}
  refreshToken(account) -> not-needed   // tokens de página sin vencimiento

rules (puras)
  validateImage(file{type,bytes,width,height}, networks[]) -> Ok | Rejected{code, humanMessage}
  usage(rows) -> bytes ; wouldExceed(used, add, max) -> bool
  crossedThresholds(prevPct, newPct, already[]) -> [70|85|95]
  mediaDeletable(post{targets[], now}) -> bool      // §4 regla de borrado
  isAbandonedUpload(media, now) -> bool             // > 24 h, sin post publicado ni retry vigente
  retryWindowOpen(target, now) -> bool              // < 7 días y attempts < 3

Publicación
  publish(postId, actor) -> { targets: [{accountId, status, permalink?, error?}] }
    - idempotente por target: un target 'published' o 'claimed' no se vuelve a ejecutar
    - falla de una red no cancela las otras; el post queda partial|published|failed
  retry(targetId) -> igual que publish para ese target; si outcomeUnknown exige confirm=true

Endpoints (todos zod; 401/403/404 sin revelar existencia entre organizaciones)
  POST /api/social/media/presign   {clientId, fileName, contentType, bytes, accountIds[]} -> {mediaId, uploadUrl, headers, free, used}
                                   | 409 {code:'quota', free, retainedBy:[{postId, bytes}]} | 422 {code:'format'|'size'|'ratio', message}
  POST /api/social/media/confirm   {mediaId} -> {width, height, bytes} (lee dimensiones; si no cumple: borra y 422)
  DELETE /api/social/media/[id]    descarta una subida/post preparado (borra archivo)
  POST /api/social/posts           {clientId, mediaId, captionBase, targets:[{accountId, captionOverride?}]} -> {postId}
  POST /api/social/posts/[id]/publish
  POST /api/social/targets/[id]/retry   {confirm?}
  GET  /api/social/accounts?clientId  -> sin tokens
  GET  /api/social/connect/meta?clientId -> 302 a Meta (state firmado)
  GET  /api/social/callback/meta       -> conecta y redirige a /contenido/social
  DELETE /api/social/accounts/[id]    solo OWNER/ADMIN: borra tokens, posts, medios, métricas de esa cuenta
  GET  /api/social/usage              -> {used, max, percent, retained:[...]} 
  POST /api/public/social/meta/data-deletion  (público, firma) -> {url, confirmation_code}
  POST /api/public/social/meta/deauthorize    (público, firma) -> 200
```

## 4. Data model & flow
Modelos Prisma nuevos (nombres de tabla = nombre del modelo, patrón del repo; todas con `organizationId`, índices por él):
- **`SocialAccount`**: `id`, `organizationId`, `contentClientId`, `network` (`INSTAGRAM|FACEBOOK`), `externalId`, `name`, `metaUserId`, `accessTokenEnc`, `scopes`, `status` (`CONNECTED|RECONNECT_NEEDED|DISCONNECTED`), `createdAt`. Único `(organizationId, network, externalId)`.
- **`SocialPost`**: `id`, `organizationId`, `contentClientId`, `captionBase` (utf8mb4), `status` (`DRAFT|PUBLISHING|PUBLISHED|PARTIAL|FAILED`), `createdById`, `createdAt`, `publishedAt`. (`contentItemId`, `scheduledAt`: columnas nulas ya presentes para la fase 2 — sin uso en fase 1.)
- **`SocialPostTarget`**: `id`, `postId`, `accountId`, `captionOverride`, `mediaType` (`IMAGE`), `status` (`PENDING|CLAIMED|PUBLISHED|FAILED`), `containerId`, `externalPostId`, `permalink`, `error`, `outcomeUnknown`, `attempts`, `claimToken`, `claimedAt`, `nextCheckAt`, `lastAttemptAt`, `publishedAt`.
- **`SocialMedia`**: `id`, `organizationId`, `postId?` (nulo hasta asociarse), `r2Key`, `url`, `kind`, `contentType`, `order`, `width`, `height`, `bytes`, `createdAt`, `confirmedAt?`, `deletedAt?`. Los bytes cuentan desde el presign (reserva) hasta `deletedAt`.
- **`StorageAlert`**: `id`, `organizationId`, `threshold`, `createdAt`. Único `(organizationId, threshold)`; al bajar 5 puntos bajo el umbral la fila se **borra** (MySQL no tiene índice único parcial, así que no se usa `clearedAt`).
- **`SocialAuditLog`**: `id`, `organizationId`, `targetId?`, `event`, `detail` JSON (sin tokens), `createdAt`.
- **`DataDeletionRequest`**: `id`, `code` (aleatorio de 24 caracteres), `metaUserId`, `status` (`PENDING|COMPLETED`), `createdAt`, `completedAt?`.
- **Enum `NotificationType`**: se añaden `STORAGE_ALERT` y `SOCIAL_ACCOUNT_RECONNECT` (`ALTER TABLE … MODIFY` del enum; el código tolera que aún no exista).
- Fuera de fase 1: `metrics_account_daily`, `metrics_post` (fase 3).

**Flujo de subida y cuota.** presign → valida reglas → limpieza perezosa (borra medios sin publicar de > 24 h y sin retry vigente; recalcula) → `used + bytes > R2_MAX_BYTES` → 409 con libre y quién retiene → si cabe, crea `SocialMedia` (reserva) y firma la subida. La reserva evita que dos subidas simultáneas rebasen el tope. confirm → `head` verifica peso real (corrige o rechaza si difiere), lee los primeros KB para dimensiones, valida proporción/ancho; si falla, borra y libera.

**Regla de borrado (`mediaDeletable`).** Se borra el archivo cuando todos los targets están `PUBLISHED`, o cuando todos están `PUBLISHED` o `FAILED` **definitivos** (`attempts ≥ 3` o fuera de la ventana de 7 días). No se borra con algún target `FAILED` con ventana abierta ni `CLAIMED`. Un post descartado antes de publicar borra al descartarse. Tras borrar quedan `permalink`, `externalPostId` y estado.

**Alertas.** Tras cada reserva y cada borrado: `pct = used / max`. Por cada umbral cruzado hacia arriba sin `StorageAlert` vigente → insertar (la restricción única hace segura la concurrencia) → notificación en el CRM + correo a `CONTACT_EMAIL` vía `sendEmail`. Si el uso baja más de 5 puntos bajo un umbral, ese aviso se marca `clearedAt` y puede volver a avisar si se cruza de nuevo (decisión del plan: evita que un solo aviso en la vida silencie para siempre; ver §7).

**Publicación (por target).** `updateMany` condicionado a `status IN (PENDING, FAILED) AND attempts<3` → `CLAIMED` con `claimToken`; si `count=0` se omite (cubre doble clic y reclamos). Instagram: crear contenedor con `image_url` → consultar `status_code` hasta `FINISHED` (máx. ~20 s) → `media_publish` → leer `permalink`. Facebook: publicar foto con `url`. Éxito → `PUBLISHED` + permalink. Error: 190/revocado → cuenta `RECONNECT_NEEDED`, target `FAILED` sin consumir intento; otro error → `FAILED`, `attempts+1`, mensaje legible. Si la red se cae **después** de enviar `media_publish`/foto, `outcomeUnknown=true` y el reintento pide confirmación explícita (spec: no republicar sin que la persona lo pida). Al terminar se recalcula el estado del post y se llama al `Reaper`.

**Desconexión y Meta.** `DELETE account` (OWNER/ADMIN) borra medios del almacenamiento, targets, posts huérfanos, auditoría ligada y la cuenta. `data-deletion`: valida firma → crea `DataDeletionRequest` → borra todo lo ligado a ese `metaUserId` → `COMPLETED` → responde `{url: <dominio>/eliminacion-de-datos?code=…, confirmation_code}`. `deauthorize`: valida firma → cuentas de ese `metaUserId` a `DISCONNECTED` y tokens vaciados.

**Borrado de un cliente de contenido.** Un único punto, `purgeClientMedia(orgId, contentClientId)`, borra del almacenamiento todos los archivos vivos de sus cuentas y publicaciones, marca `deletedAt`, escribe auditoría y recién entonces deja proceder el borrado del cliente (la cascada de base de datos elimina el resto). Se invoca desde la ruta que borra clientes de contenido y desde la herramienta MCP `delete_content_client`. Si el almacenamiento falla, el borrado del cliente se detiene con un error claro (mejor un borrado fallido que archivos huérfanos).

**Auditoría.** `audit(orgId, event, {targetId?, detail})` escribe una fila sin tokens; los eventos son `ACCOUNT_DISCONNECTED`, `META_DATA_DELETION`, `META_DEAUTHORIZE`, `CLIENT_PURGED` y `OUTCOME_UNKNOWN`.

**Páginas legales.** Componentes de servidor con un diseño común y texto en un módulo; fecha de última actualización visible; enlaces en el pie de la landing. `/eliminacion-de-datos?code=` consulta solo estado y fecha por código.

## 5. Testing strategy
Ejecutor existente: `node --test 'src/**/*.test.ts'` (sin BD, con dobles). Reglas puras en `src/lib/social/rules/*.test.ts`.

| Criterio del spec | Nivel | Qué afirma | Qué se simula |
| --- | --- | --- | --- |
| Páginas legales abiertas sin sesión; contenido (Uso Limitado Google, ARCO, revocar) | Contrato (acceso) + unitaria (texto) | `resolveRouteAccess` marca públicas las 3 rutas; el texto contiene las cláusulas obligatorias | — |
| Conectar IG+FB; sin tokens en respuestas | Integración con doble de Graph API | `connect` crea cuentas, cifra, y el serializador de cuentas no contiene tokens (prueba de forma, también sobre `/api/social/accounts`) | Graph API |
| Autorización cancelada | Unitaria | callback con `error` no crea cuentas y redirige con mensaje | Graph API |
| Estado OAuth inválido/vencido/otra sesión | Unitaria | `OAuthState` rechaza firma mala, vencimiento y nonce distinto | reloj |
| Rechazo PNG / 9:16 con Instagram | Unitaria | `validateImage` devuelve motivo claro y no se llama al storage | — |
| Publicar válida en IG y FB | Integración | dos llamadas con los parámetros correctos, estados `PUBLISHED`, permalinks | Graph API |
| IG ok + FB falla → parcial, sin borrar | Unitaria + integración | estado `PARTIAL`; `mediaDeletable` = false | Graph API |
| Reintentar solo FB → completo y borra | Integración | solo el target fallido se ejecuta; luego `Reaper` borra | Graph API, storage |
| Todo publicado → archivo borrado, bytes bajan, enlace queda | Integración | `deletedAt` fijo; `usage` baja; permalink intacto | storage |
| Cuota: 7,95 GB + archivo → 409 con libre y retenedores | Unitaria | `wouldExceed`; payload 409 | — |
| Umbrales 70/85/95 sin repetir; reseteo con histéresis | Unitaria | `crossedThresholds` y el estado de `StorageAlert` ante secuencias | — |
| Limpieza perezosa 24 h; no toca retry vigente | Unitaria | `isAbandonedUpload` con reloj; respeta `retryWindowOpen` | reloj |
| Descartar preparada → borra | Integración | archivo borrado y espacio baja | storage |
| No-admin no ve/ejecuta «Desconectar»; admin sí | Contrato | `DELETE account` 403 para MEMBER, 200 para ADMIN/OWNER; la UI oculta el botón | sesión |
| Eliminación de Meta firmada / firma inválida / desautorización | Unitaria + integración | `MetaSignedRequest` con vectores válidos e inválidos; solo la válida borra; respuesta con código y URL | — |
| Cuenta revocada → no publica y marca reconectar | Integración | error 190 → `RECONNECT_NEEDED`, intento no consumido | Graph API |
| Visitante o sin acceso a contenido → denegado | Contrato | `resolveRouteAccess` + 401/403 en cada ruta de `/api/social`; aislamiento entre organizaciones (patrón de `org-isolation.test.ts`) | sesión |
| Doble clic en publicar | Unitaria | segundo `updateMany` devuelve `count=0` y no llama a la red | Graph API |
| Punta a punta | Manual registrado | publicar en una cuenta IG y una página FB de prueba con rol en la app; capturas, bucket antes/después, solicitud firmada de ejemplo | real |

## 6. Sequencing & dependencies
1. **SQL + modelos Prisma + enum** (muestra el SQL; **espera el OK de la dueña antes de aplicar**). Prerrequisito de todo lo que toca BD.
2. **Núcleo puro** con pruebas: reglas de imagen, cuota/umbrales, borrado, ventana de reintento, `TokenVault`, `OAuthState`, `MetaSignedRequest`, dimensiones de imagen. Independiente de 1; paralelizable.
3. **StorageProvider R2 + QuotaService + rutas de medios** (presign/confirm/descartar/uso, limpieza perezosa, alertas). Depende de 1 y 2.
4. **Páginas legales + rutas públicas + permisos + navegación + pie** (independiente; paralelizable con 3). Toca `permissions.ts` y `middleware`: revisión humana (regla #19).
5. **OAuth Meta + cuentas + UI de cuentas + desconexión por administrador**. Depende de 1, 2 y 4.
6. **Publisher + rutas de posts + composer y historial en `/contenido/social`**. Depende de 3 y 5.
7. **Avisos de Meta (`data-deletion`, `deauthorize`) + página de estado**. Depende de 1, 2 y 4.
7b. **Purga al borrar un cliente de contenido** (T024). Depende de 1, 3 y 5 (usa el almacenamiento y la desconexión); se integra en la ruta y en el MCP existentes.
8. **Documentación de configuración manual** (app de Meta en modo desarrollo, bucket R2 con dominio `media.noxthy.co`, CORS para PUT desde `www.noxthy.co`, regla de ciclo de vida de 7 días, variables en Vercel, cron externo no requerido en fase 1) y **prueba punta a punta manual**.

Cada paso lleva revisión por nivel de riesgo: 1, 4, 5 y 7 son tier 2 (panel de tres refutadores y aprobación humana).

## 7. Risks & open decisions
1. **Aprobación de Meta (alto impacto, fuera de control).** App en modo desarrollo: solo cuentas con rol. *Mitigación:* la dueña envía App Review en paralelo apenas existan las páginas legales (paso 4); la fase 1 no depende de ello.
2. **Meta no puede leer la imagen (media bajo `media.noxthy.co`).** Instagram descarga `image_url`; protección anti-bots o hotlink de Cloudflare puede bloquearlo. *Mitigación:* regla WAF que permita el agente de Meta; la prueba punta a punta lo detecta primero; mensaje claro de error.
3. **CORS del bucket.** Sin permitir `PUT` desde `https://www.noxthy.co` la subida directa falla en el navegador. *Mitigación:* documentado en el paso 8 y comprobado en la prueba punta a punta.
4. **Charset `utf8mb4` de Hostinger.** Si la base o tablas heredan `latin1`, los emojis se corrompen. *Mitigación:* el SQL fija `utf8mb4` por tabla y una tarea verifica insertando un emoji.
5. **Conexiones del hosting compartido.** `connection_limit=5` por instancia puede agotar el máximo remoto con tráfico concurrente. *Mitigación:* el límite ya es configurable por la URL de la base; si aparece el error, bajar a 2 en Vercel (sin cambio de código).
6. **Estado ambiguo tras caída de red** (publicó pero no respondió). *Mitigación:* `outcomeUnknown` y confirmación en el reintento; criterio probado.
7. **Retención de archivos de posts fallidos.** El spec dice que no se borran mientras haya reintento posible; sin tope sería una fuga. *Decisión del plan:* ventana de 7 días (alineada con la regla de 7 días del proveedor) tras la cual el target es definitivo; **se añade como suposición al spec para veto**.
8. **Avisos de espacio con reseteo.** *Decisión del plan:* un aviso por umbral y «episodio»; se reinicia al bajar 5 puntos bajo el umbral. Interpretación del criterio «sin repetirse»; **añadida al spec para veto**.
9. **Rutas públicas de Meta.** Una firma mal validada permitiría borrar datos ajenos. *Mitigación:* comparación en tiempo constante, rechazo de algoritmo distinto de HMAC-SHA256, solo borra por `metaUserId` de la firma, pruebas con vectores; revisión de seguridad por el panel.
10. **Versión de la Graph API.** La versión vigente cambia; se fija en una constante configurable y se verifica contra la documentación al implementar el paso 5.
11. **Dimensiones de imagen sin descargar todo.** Una foto con miniatura EXIF grande puede ocultar el tamaño real más allá de los primeros KB. *Mitigación:* leer hasta 512 KB y, si no se encuentra, rechazar con «no se pudo leer la imagen».
13. **Borrado de cliente y archivos huérfanos.** *Resuelto (análisis #3):* la purga previa de T024; riesgo residual: si el almacenamiento está caído, el cliente no se puede borrar hasta que vuelva.
12. **Dependencias nuevas:** SDK de S3 compatible (firmado de subidas) y lector de dimensiones de imagen. *Decisión abierta mínima:* confirmar tamaño de bundle al implementar; si el SDK completo pesa, usar una librería ligera de firmado.

## Aislamiento
`rsc` indica que `main` está abierto en este proyecto: el trabajo va directo en `main` sin rama propia, y no se hace push sin tu OK explícito.

## Tasks
<!-- generated by tasks on 2026-12-02; IDs are stable, do not renumber -->

Notas de lectura. **Trace:** AC1…AC21 son los criterios del spec en su orden (AC22 y AC23 se añadieron tras el análisis) (AC1 páginas legales abiertas · AC2 contenido de privacidad · AC3 conectar IG+FB · AC4 autorización cancelada · AC5 no-admin sin «Desconectar» · AC6 admin desconecta y borra · AC7 rechazo PNG/9:16 · AC8 publicar válida · AC9 parcial sin borrar · AC10 reintento solo FB · AC11 todo publicado borra archivo · AC12 limpieza 24 h · AC13 tope de 8 GB · AC14 umbrales · AC15 descartar preparada · AC16 eliminación Meta firmada · AC17 firma inválida · AC18 desautorización · AC19 acceso revocado · AC20 visitante/sin acceso · AC21 doble clic · AC22 borrar un cliente purga sus archivos · AC23 registro de auditoría). Una tarea de cimientos traza a los criterios que habilita. **Risk** es la salida de `rsc risk` sobre las rutas esperadas; `implement` la recalcula con el diff real. Además, por constitución #19, las tareas que tocan permisos, middleware o rutas públicas (T011, T017) pasan por revisión humana aunque `rsc risk` marque 1. **Done-check estándar:** `node --test <archivo>` en verde (escrito primero en rojo) y sin errores de tipos nuevos en los archivos tocados (`npx tsc --noEmit | grep <ruta>` vacío; la base ya trae errores previos ajenos).

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 |  | Escribir `prisma/sql/social-hub-fase-1.up.sql`/`.down.sql` y los modelos Prisma (`SocialAccount`, `SocialPost`, `SocialPostTarget`, `SocialMedia`, `StorageAlert`, `SocialAuditLog`, `DataDeletionRequest`) y los dos tipos nuevos de `NotificationType` | `npx prisma validate` y `npx prisma generate` sin error; el `.down.sql` revierte exactamente lo que crea el `.up.sql` (revisado línea a línea); NADA aplicado a la BD | — | AC3, AC6, AC8, AC11, AC14, AC16 | 1 |
| T002 |  | **Compuerta humana:** mostrar el SQL a la dueña y, solo con su OK, aplicarlo a la BD | OK explícito de la dueña citado; `SHOW CREATE TABLE` de cada tabla muestra `utf8mb4`; un caption con emoji se inserta y se lee igual; existen los dos valores nuevos del enum; **paridad con el esquema:** `prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma` no propone cambios sobre las 7 tablas ni el enum; `SHOW INDEX` de `StorageAlert`, `SocialPostTarget` y `DataDeletionRequest` muestra sus UNIQUE (`Non_unique=0`) y las FK de `information_schema` dan CASCADE (SET NULL en `SocialMedia.postId`) | T001 | AC3, AC8 | 1 |
| T003 | [P] | Implementar `rules/image.ts`: `validateImage` por red y lector de dimensiones JPEG/PNG desde los primeros bytes | `node --test src/lib/social/rules/image.test.ts`: PNG con Instagram → motivo «solo JPEG»; 9:16 → «proporción»; JPEG 4:5 ≤ 8 MB → ok; solo Facebook admite PNG < 10 MB; ancho < 320 rechaza; archivo ilegible → «no se pudo leer» | — | AC7 | 1 |
| T004 | [P] | Implementar `rules/quota.ts`: `usage`, `wouldExceed`, `crossedThresholds` con reinicio de 5 puntos | `node --test src/lib/social/rules/quota.test.ts`: 7,95 GB + archivo → excede; 70→85→95 cada uno una vez; baja 5 puntos y re-cruza → avisa de nuevo; baja menos de 5 → no | — | AC13, AC14 | 1 |
| T005 | [P] | Implementar `rules/retention.ts`: `mediaDeletable`, `isAbandonedUpload`, `retryWindowOpen` | `node --test src/lib/social/rules/retention.test.ts`: todo publicado → borra; parcial con ventana abierta → no; fallido con 3 intentos o > 7 días → definitivo; subida > 24 h sin post → abandonada; con retry vigente → no | — | AC9, AC11, AC12 | 1 |
| T006 | [P] | Implementar `token-vault.ts` (cifrado con `TOKEN_ENC_KEY` sobre `secret-box`) y `oauth-state.ts` (estado firmado, vencimiento 10 min, nonce atado a cookie) | `node --test src/lib/social/token-vault.test.ts src/lib/social/oauth-state.test.ts`: ida y vuelta; clave equivocada → `null`; falta de clave → error claro; estado con firma mala, vencido o nonce distinto → rechazado | — | AC3, AC4 | 2 |
| T007 | [P] | Implementar `meta-signed-request.ts`: validar `signed_request` (HMAC-SHA256, tiempo constante) | `node --test src/lib/social/meta-signed-request.test.ts`: vector válido → `{user_id}`; firma alterada, algoritmo distinto, formato roto, secreto vacío → rechazado | — | AC16, AC17, AC18 | 1 |
| T008 | [P] | Definir `StorageProvider`, implementar R2 (firmado de subida, `head`, `getRange`, `delete` idempotente, `list`) y un doble en memoria para pruebas | `node --test src/lib/social/storage/storage.test.ts` sobre el doble y sobre el firmador con una URL conocida; `delete` repetido no falla | — | AC11, AC13 | 1 |
| T009 |  | Implementar `QuotaService`: uso vivo, reserva al presignar, evaluación de umbrales, aviso (notificación + `sendEmail` a `CONTACT_EMAIL`) con inserción única por umbral | `node --test src/lib/social/quota-service.test.ts` con BD simulada: dos reservas concurrentes no rebasan 8 GB; un aviso por umbral; fallo del correo no rompe la subida; enum ausente tolerado | T002, T004, T008 | AC13, AC14 | 1 |
| T010 |  | Rutas de medios: `presign`, `confirm`, descartar y `usage`, con limpieza perezosa de 24 h y 409 con libre + retenedores | `node --test src/lib/social/media-service.test.ts`: PNG+Instagram → 422 sin tocar storage; sobre el tope → 409 con `free` y `retainedBy`; `confirm` con peso distinto corrige o rechaza; abandonada > 24 h se borra y baja el uso; descartar borra el archivo; `GET /api/social/usage` también ejecuta la limpieza perezosa (una subida abandonada > 24 h se borra al llamarlo) | T003, T005, T008, T009 | AC7, AC12, AC13, AC15 | 1 |
| T011 |  | Cableado de acceso: `/api/social/**` → módulo `content` (los avisos de Meta ya quedan públicos por vivir bajo `/api/public/`, sin tocar permisos para ellos); `/privacidad`, `/terminos`, `/eliminacion-de-datos` públicas por ruta exacta; entrada «Social Hub» en la navegación de Contenido | `node --test src/lib/permissions*.test.ts src/lib/crm-navigation.test.ts` actualizados y en verde: visitante → público en las 3 páginas y en `/api/public/social/meta/*`, 401/redirige en `/api/social/accounts`; `npm test` sin ningún fallo (línea base medida el 2026-12-02: 703 pruebas, 0 fallos) | — | AC1, AC20 | 1 |
| T012 |  | Crear las tres páginas legales en español (texto base, fecha visible, aviso de revisión legal) y los enlaces en el pie de la landing | `node --test src/lib/social/legal-content.test.ts`: la privacidad contiene la declaración de Uso Limitado de Google, ARCO/LFPDPPP, revocar en Meta/TikTok/LinkedIn/Google, menores de 18, borrado automático; los tres textos incluyen `info@noxy.digital` y `+52 998 172 5547`; abrir las 3 URLs en el servidor local sin sesión responde 200 | T011 | AC1, AC2 | 1 |
| T013 |  | Implementar conexión con Meta: inicio de OAuth, callback (estado, intercambio de código, descubrimiento de páginas y cuentas de Instagram vinculadas, guardado cifrado) y `GET /api/social/accounts` sin tokens | `node --test src/lib/social/connect.test.ts` con Graph simulada: conecta IG y FB bajo el cliente del estado; `error=access_denied` no crea nada y redirige con mensaje; **el callback compara `userId` del estado con la sesión y exige acceso a `orgId` y `clientId`, y borra la cookie del nonce al consumirla (un segundo intento con el mismo estado → rechazado)**; ninguna cuenta sin Instagram vinculado se crea y se explica; la respuesta de `/accounts` no contiene tokens (prueba de forma) | T002, T006, T011 | AC3, AC4 | 1 |
| T014 |  | Implementar `audit` (registro sin tokens en `SocialAuditLog`), `DELETE /api/social/accounts/[id]` solo para OWNER/ADMIN y el borrado en cascada (medios en almacenamiento, targets, posts huérfanos, cuenta) reutilizable | `node --test src/lib/social/disconnect.test.ts`: MEMBER → 403; ADMIN y OWNER → 200; el almacenamiento queda sin los archivos; otra organización → 404; escribe `ACCOUNT_DISCONNECTED` en auditoría sin tokens | T008, T013 | AC5, AC6, AC23 | 1 |
| T015 |  | Implementar `MetaProvider.publishStep` para Instagram (contenedor → `FINISHED` → publicar → permalink) y Facebook (foto), con errores clasificados | `node --test src/lib/social/providers/meta.test.ts` con Graph simulada: parámetros exactos de cada llamada; contenedor no listo a los 20 s → «tardó demasiado»; error 190 → `reconnect`; caída tras enviar publicar → `outcomeUnknown` | T013 | AC8, AC19 | 1 |
| T016 |  | Implementar `Publisher` y `Reaper` y las rutas de posts (crear, publicar, reintentar un target) con reclamo atómico | `node --test src/lib/social/publisher.test.ts`: IG ok + FB falla → `PARTIAL`, sin borrar; reintento solo de FB → `PUBLISHED` y borra; todo publicado borra y conserva permalink; doble clic → una sola llamada por cuenta; cuenta revocada → no publica, `RECONNECT_NEEDED`, intento no consumido y crea la notificación `SOCIAL_ACCOUNT_RECONNECT`; `outcomeUnknown` exige `confirm` y escribe `OUTCOME_UNKNOWN` en auditoría; **aislamiento:** los `accountId` y `mediaId` del cuerpo se validan contra `organizationId` y `contentClientId` del post (conteo distinto → 404, sin crear nada) | T005, T010, T014, T015 | AC8, AC9, AC10, AC11, AC19, AC21, AC23 | 1 |
| T017 |  | Implementar `POST /api/public/social/meta/data-deletion` y `/deauthorize` (bajo `app/api/public/`, por firma; P11/P18) y `DataDeletionRequest`, con auditoría `META_DATA_DELETION` y `META_DEAUTHORIZE` | `node --test src/lib/social/meta-callbacks.test.ts`: firma válida → borra solo lo de ese `metaUserId`, devuelve `{url, confirmation_code}` con `url` que apunta a `/eliminacion-de-datos?code=`; firma inválida → 401/400 y 0 borrados; desautorización → cuentas `DISCONNECTED` y tokens vacíos | T002, T007, T011, T014 | AC16, AC17, AC18, AC23 | 1 |
| T018 |  | Implementar la consulta de estado en `/eliminacion-de-datos?code=` | `node --test src/lib/social/deletion-status.test.ts`: código válido → estado y fecha, sin datos personales; código inexistente → mensaje neutro; sin `code` → la página de pasos | T012, T017 | AC16 | 1 |
| T019 |  | Construir `/contenido/social` (maqueta v2 aprobada el 2026-12-03: popup de nueva publicación, iconos de red, texto igual o distinto por red, «Ahora»/«Programar», calendario de publicadas y programadas, menú de tres puntos por cuenta): cuentas por cliente (botón «Conectar» y, solo para administradores, «Desconectar y borrar datos»), barra de espacio, composer (imagen, texto base, texto por cuenta, contador, «Publicar ahora»), estado por cuenta con enlace y «Reintentar» | Capturas aprobadas contra el boceto de la dueña (boceto aprobado **antes** de construir); `npx tsc --noEmit` sin errores nuevos; `node --test src/lib/social/ui-rules.test.ts` para visibilidad del botón por rol y contadores; abrir la página llama a `usage` (limpieza perezosa); teclado con foco visible, `role="status"` en los avisos, 375 px sin scroll horizontal y tokens de `DESIGN.md` verificados en el navegador | T010, T013, T014, T016, T025 | AC3, AC5, AC8, AC9, AC12, AC13, AC24, AC25, AC26, AC27 | 1 |
| T020 |  | Pruebas de contrato de acceso y aislamiento entre organizaciones sobre todas las rutas de `/api/social` | `node --test src/lib/social/access.test.ts`: cada ruta con visitante → 401; usuario sin módulo `content` → 403; usuario de otra organización → 404 (patrón de `org-isolation.test.ts`); solo `/api/public/social/meta/*` aceptan petición sin sesión; ninguna respuesta de ninguna ruta contiene tokens (prueba de forma sobre cada ruta); `POST /api/social/posts` con un `accountId` de otra organización → 404 | T016, T017 | AC3, AC5, AC20 | 1 |
| T021 | [P] | Documentar la configuración manual y completar `.env.example` (sin valores): app de Meta en modo desarrollo y lista de revisión, bucket R2 con `media.noxthy.co`, CORS de `PUT` desde `https://www.noxthy.co`, regla WAF para el agente de Meta, ciclo de vida de 7 días, variables de Vercel (con `TOKEN_ENC_KEY` distinta de `AUTH_SECRET`, generada con `openssl rand -base64 48`), nota de que el cron no hace falta en la fase 1 | `git diff --stat` muestra solo `.env.example` (nombres de variable, cero secretos; `grep -E "=.+" ` sobre las líneas nuevas vacío) y `02-DOCS/wiki/ftd/social-hub-setup.md`; checklist de variables = `TOKEN_ENC_KEY`, `R2_*`, `META_*`, `CONTACT_EMAIL`, `NEXT_PUBLIC_BASE_URL` | — | AC3, AC8 | 2 |
| T022 |  | Prueba punta a punta manual en una cuenta de Instagram y una página de Facebook de prueba con rol en la app, y archivo de verificación | `02-DOCS/wiki/sdd/verifications/social-hub-fase-1-2026-12-XX.md` con: capturas de las dos publicaciones, barra de espacio, objeto en el bucket antes y después de publicar, y una solicitud firmada de ejemplo contra `data-deletion` | T012, T018, T019, T020, T021, T024, T025 | AC3, AC8, AC9, AC10, AC11, AC16, AC22, AC24, AC25 | 1 |
| T024 |  | Implementar `purgeClientMedia` (usa `audit` de T014) e integrarlo en la ruta que borra clientes de contenido y en la herramienta MCP `delete_content_client` (primero purga, luego borra) | `node --test src/lib/social/purge.test.ts`: cliente con medios → el almacenamiento queda sin sus archivos, el uso baja y se escribe `CLIENT_PURGED`; almacenamiento caído → el cliente NO se borra y el error es claro; cliente sin medios → borra normal; las pruebas existentes de `delete_content_client` (`tool-coverage`) siguen en verde | T008, T014 | AC22, AC23 | 1 |
| T025 |  | Implementar programación: `scheduledAt` y estado `SCHEDULED` al crear (fecha futura, máx. 60 días, America/Cancun), cancelar una programada, y `GET /api/cron/social-publish` (convención de los demás crons; `Authorization: Bearer CRON_SECRET` en tiempo constante, 401 sin él, 503 si falta el secreto: nunca abierto) que publica los posts vencidos con el reclamo atómico de T016, en lotes con tope y presupuesto de tiempo | `node --test src/lib/social/scheduler.test.ts`: programar en el pasado/>60 días → 422; programada no se publica antes de su hora; vencida se publica una vez aunque se llame dos veces a la vez; sin secreto → 401 y no toca nada; cancelar libera archivo y espacio; un post programado no se descarta ni se limpia como abandonado; lote con tope (sin `take` silencioso) | T016, T024 | AC24, AC25, AC26, AC27 | 1 |
| T023 |  | Cierre: todas las comprobaciones en verde | cada fila marcada; `npm test`: 0 fallos (línea base medida: 703 pruebas); `npx tsc --noEmit` ≤ 52 errores y ninguno nuevo en archivos tocados; `npx eslint` sobre los archivos nuevos sin errores; `npm run build` termina bien; los 23 criterios cubiertos en el archivo de verificación | todas | AC1–AC27 | — |

**Interfaces de las tareas con contrato entre sí**

**T003 — Interfaces**
- Produces: `validateImage(file: {contentType: string; bytes: number; width: number; height: number}, networks: ("INSTAGRAM"|"FACEBOOK")[]) -> {ok: true} | {ok: false; code: "format"|"size"|"ratio"|"width"|"unreadable"; message: string}`; `readImageSize(head: Buffer) -> {width: number; height: number; type: "jpeg"|"png"} | null`

**T004 — Interfaces**
- Produces: `usage(rows: {bytes: number; deletedAt: Date | null}[]) -> number`; `wouldExceed(used: number, add: number, max: number) -> boolean`; `crossedThresholds(prevPct: number, newPct: number, active: (70|85|95)[]) -> (70|85|95)[]` (los activos son los umbrales con aviso vigente sin reiniciar); `thresholdsToClear(pct: number, active: (70|85|95)[]) -> (70|85|95)[]` (los que bajaron 5 puntos o más)

**T005 — Interfaces**
- Produces: `mediaDeletable(post: {targets: {status: "PENDING"|"CLAIMED"|"PUBLISHED"|"FAILED"; attempts: number; lastAttemptAt: Date | null}[]}, now: Date) -> boolean`; `isAbandonedUpload(media: {createdAt: Date; postId: string | null; deletedAt: Date | null}, now: Date) -> boolean`; `retryWindowOpen(t: {status: string; attempts: number; lastAttemptAt: Date | null}, now: Date) -> boolean`

**T006 — Interfaces**
- Produces: `sealToken(plain: string) -> string` y `openToken(box: string) -> string | null` (clave `TOKEN_ENC_KEY`); `signState(p: {orgId: string; userId: string; clientId: string}, nonce: string, now: Date) -> string` y `verifyState(state: string, cookieNonce: string, now: Date) -> {orgId; userId; clientId} | null`

**T007 — Interfaces**
- Produces: `parseSignedRequest(raw: string, appSecret: string) -> {user_id: string} | null`

**T008 — Interfaces**
- Produces: `StorageProvider { presignPut(key: string, contentType: string, bytes: number, ttlSeconds: number): Promise<{url: string; headers: Record<string,string>}>; head(key: string): Promise<{bytes: number; contentType: string} | null>; getRange(key: string, from: number, to: number): Promise<Buffer>; delete(key: string): Promise<void>; list(prefix: string): Promise<{key: string; bytes: number}[]> }`

**T009 — Interfaces**
- Consumes: T004 (`usage`, `wouldExceed`, `crossedThresholds`, `thresholdsToClear`), T008 (`StorageProvider`), `sendEmail({to, subject, html})` de `src/lib/email.ts`
- Produces: `reserve({orgId, contentClientId, r2Key, url, contentType, bytes}) -> {ok: true; mediaId: string} | {ok: false; free: number; retainedBy: {postId: string | null; bytes: number}[]}` (la fila `SocialMedia` exige clave y cliente); `release(orgId, mediaId)` (filtra por organización; todo camino que libere espacio —limpieza perezosa, descartar, purga de cliente— debe llamar a `release` para reiniciar avisos); `getUsage(orgId) -> {used: number; max: number; percent: number}`

**T010 — Interfaces**
- Consumes: T003 `validateImage`, T005 `isAbandonedUpload`, T008 `StorageProvider`, T009 `reserve/release/getUsage`
- Produces: `POST /api/social/media/presign` → `200 {mediaId, uploadUrl, headers, free, used}` | `409 {code:"quota", free, retainedBy:[{postId, bytes}]}` | `422 {code:"format"|"size"|"ratio"|"width", message}`; `POST /api/social/media/confirm {mediaId}` → `200 {width, height, bytes}` | `422`; `DELETE /api/social/media/[id]` → `200 {ok: true}`; `GET /api/social/usage` → `200 {used, max, percent, retained}` y ejecuta `cleanupAbandoned(orgId)`

**T013 — Interfaces**
- Consumes: T006 `sealToken`, `signState`, `verifyState`; la sesión del CRM
- Produces: `GET /api/social/connect/meta?clientId=` → 302 a Meta; `GET /api/social/callback/meta` → 302 a `/contenido/social?connected=n` o `?error=<código>`; `GET /api/social/accounts?clientId=` → `200 {accounts: [{id, network, name, status, contentClientId}]}` (nunca token)

**T014 — Interfaces**
- Consumes: T008 `StorageProvider.delete`; T013 modelo `SocialAccount`
- Produces: `audit(orgId: string, event: "ACCOUNT_DISCONNECTED"|"META_DATA_DELETION"|"META_DEAUTHORIZE"|"CLIENT_PURGED"|"OUTCOME_UNKNOWN", data: {targetId?: string; detail: Record<string, unknown>}) -> void` (sin tokens; la usan T016, T017 y T024); `deleteAccountCascade(orgId: string, accountId: string) -> {deletedMedia: number}` (reutilizada por T017 y T024); `DELETE /api/social/accounts/[id]` → `200 {ok: true}` | `403` si no es OWNER/ADMIN | `404`

**T015 — Interfaces**
- Consumes: T013 `SocialAccount` con `accessTokenEnc`; `openToken`
- Produces: `SocialProvider.publishStep(target, media) -> {ok: true; externalPostId: string; permalink: string} | {ok: false; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean}` (contrato que T016 consume)

**T016 — Interfaces**
- Consumes: `SocialProvider.publishStep(target, media) -> {ok: true; externalPostId: string; permalink: string} | {ok: false; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean}` (T015); `mediaDeletable` (T005)
- Produces: `publish(postId, actor) -> {status: "PUBLISHED"|"PARTIAL"|"FAILED"; targets: {accountId: string; status: string; permalink: string | null; error: string | null}[]}`; `retryTarget(targetId, {confirm?: boolean}) -> igual`

**T017 — Interfaces**
- Consumes: T007 `parseSignedRequest(raw, appSecret) -> {user_id} | null`; T014 `deleteAccountCascade`
- Produces: `POST /api/public/social/meta/data-deletion` (cuerpo `signed_request`) → `200 {url: string, confirmation_code: string}` | `400`; `POST /api/public/social/meta/deauthorize` → `200 {}` | `400`

**T024 — Interfaces**
- Consumes: T008 `StorageProvider.delete`, T014 `deleteAccountCascade` y `audit`
- Produces: `purgeClientMedia(orgId: string, contentClientId: string) -> {deletedMedia: number}` (lanza `StoragePurgeError` si el almacenamiento falla y el borrado del cliente se aborta; escribe `CLIENT_PURGED`)

## Review Workload Forecast

| Dimension | Forecast | Why |
| --- | --- | --- |
| Estimated changed lines | 3 500–4 500 (≈ 1 700 de código, ≈ 1 500 de pruebas, ≈ 600 de páginas legales y documentación) | 24 tareas, 9 módulos puros con pruebas, 8 rutas, 3 páginas legales, 1 pantalla |
| Files / areas | ~55 archivos: esquema y SQL, `src/lib/social/**`, `app/api/social/**`, 3 páginas legales, `app/contenido/social`, permisos y navegación, pruebas, docs | todo bajo `social/` salvo cableado de acceso, pie de la landing, `.env.example` |
| Risk | máximo tier 2: T006 (tokens y estado OAuth) y T021 (`.env.example`); resto tier 1. Revisión humana adicional por constitución #19 en T011 y T017, y por la dueña en T002 (SQL) y T019 (boceto) | tier 2 → tres refutadores; la compuerta del SQL y el boceto son decisiones de la dueña, no del agente |
| Suggested delivery | `autochain` en tramos, no un solo PR: (1) T001–T002, (2) T003–T010, (3) T011–T012 y T017–T018, (4) T013–T016, (5) T019–T023 | muy por encima del presupuesto de 400 líneas; cada tramo es revisable y verificable por separado |

**Orden recomendado y paralelismo:** T003, T004, T005, T006, T007, T008 y T021 no comparten archivos ni estado y pueden hacerse en paralelo una vez aprobado el SQL (T001/T002 no los bloquean). No hay `config.yaml` de SDD: se calibra con `sdd-init` antes de `implement` si quieres presupuestos de revisión automáticos.

<!-- Ronda 1 de revisión de T001 (2026-12-02): F3 → FK de SocialPostTarget.organizationId y validación en T016/T020; F1/F2 → paridad y comprobación contra BD real en T002; F4 refutado (T024 cubre las dos únicas vías de borrado). Regla: toda vía futura de borrado de cliente u organización debe pasar por purgeClientMedia. -->
