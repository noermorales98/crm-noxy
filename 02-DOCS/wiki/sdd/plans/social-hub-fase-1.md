---
type: plan
title: Plan — Social Hub, fase 1
description: CÓMO se construye la fase 1 del Social Hub — componentes, contratos, datos, pruebas, orden y riesgos.
tags: [sdd, plan, social-hub, contenido]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: social-hub-fase-1
status: draft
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
Meta ──(firma)──► /api/social/meta/data-deletion · /api/social/meta/deauthorize   [públicas]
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
- **`OAuthState`**: estado firmado (HMAC con `AUTH_SECRET`) con org, usuario, cliente, nonce y vencimiento de 10 min, más el nonce en cookie `HttpOnly` para atarlo al navegador (anti-CSRF).
- **`MetaSignedRequest`** (puro): valida `signed_request` con el secreto de la app.
- **Páginas legales** y **sección `/contenido/social`** (cuentas por cliente, espacio, composer, historial reciente).

**Decisión principal: la publicación de la fase 1 es síncrona dentro de una petición, no una máquina de estados.** Una imagen termina en segundos en ambas redes; el contenedor de Instagram de una imagen suele quedar `FINISHED` casi de inmediato. Se corre cada target en paralelo con límite de tiempo y `maxDuration` de la ruta en 60 s. Si Instagram no está `FINISHED` a los ~20 s, el target pasa a «falló: tardó demasiado, reintenta» (el reintento crea un contenedor nuevo). *Alternativa descartada:* el esquema reloj+`processing` del encargo ya en la fase 1: añade tabla de reclamación, cron y reintentos para un caso (imagen) que no los necesita; llega en la fase 2 con video, y el modelo de datos ya trae `status`, `containerId`, `attempts`, `claimToken`, `nextCheckAt` para no migrar dos veces.

**Decisión secundaria: no hay selector de páginas tras OAuth.** El cuadro de permisos de Meta ya deja elegir qué páginas y cuentas de Instagram se otorgan; el callback conecta todas las otorgadas bajo el cliente del estado. Menos pantallas y menos estado temporal que guardar.

**Decisión de acceso:** `/api/social/**` queda bajo el módulo `content` (como `/api/content`), salvo `/api/social/meta/**` que es público y se autentica por firma; el callback OAuth exige sesión (es el navegador de la persona). Las páginas `/privacidad`, `/terminos` y `/eliminacion-de-datos` se agregan a las públicas por **ruta exacta** (la función actual solo admite prefijos con `/` final).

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
  POST /api/social/meta/data-deletion  (público, firma) -> {url, confirmation_code}
  POST /api/social/meta/deauthorize    (público, firma) -> 200
```

## 4. Data model & flow
Modelos Prisma nuevos (nombres de tabla = nombre del modelo, patrón del repo; todas con `organizationId`, índices por él):
- **`SocialAccount`**: `id`, `organizationId`, `contentClientId`, `network` (`INSTAGRAM|FACEBOOK`), `externalId`, `name`, `metaUserId`, `accessTokenEnc`, `scopes`, `status` (`CONNECTED|RECONNECT_NEEDED|DISCONNECTED`), `createdAt`. Único `(organizationId, network, externalId)`.
- **`SocialPost`**: `id`, `organizationId`, `contentClientId`, `captionBase` (utf8mb4), `status` (`DRAFT|PUBLISHING|PUBLISHED|PARTIAL|FAILED`), `createdById`, `createdAt`, `publishedAt`. (`contentItemId`, `scheduledAt`: columnas nulas ya presentes para la fase 2 — sin uso en fase 1.)
- **`SocialPostTarget`**: `id`, `postId`, `accountId`, `captionOverride`, `mediaType` (`IMAGE`), `status` (`PENDING|CLAIMED|PUBLISHED|FAILED`), `containerId`, `externalPostId`, `permalink`, `error`, `outcomeUnknown`, `attempts`, `claimToken`, `claimedAt`, `nextCheckAt`, `lastAttemptAt`, `publishedAt`.
- **`SocialMedia`**: `id`, `organizationId`, `postId?` (nulo hasta asociarse), `r2Key`, `url`, `kind`, `contentType`, `order`, `width`, `height`, `bytes`, `createdAt`, `confirmedAt?`, `deletedAt?`. Los bytes cuentan desde el presign (reserva) hasta `deletedAt`.
- **`StorageAlert`**: `id`, `organizationId`, `threshold`, `createdAt`, `clearedAt?`. Único `(organizationId, threshold)` mientras no esté limpiado.
- **`SocialAuditLog`**: `id`, `organizationId`, `targetId?`, `event`, `detail` JSON (sin tokens), `createdAt`.
- **`DataDeletionRequest`**: `id`, `code` (aleatorio de 24 caracteres), `metaUserId`, `status` (`PENDING|COMPLETED`), `createdAt`, `completedAt?`.
- **Enum `NotificationType`**: se añaden `STORAGE_ALERT` y `SOCIAL_ACCOUNT_RECONNECT` (`ALTER TABLE … MODIFY` del enum; el código tolera que aún no exista).
- Fuera de fase 1: `metrics_account_daily`, `metrics_post` (fase 3).

**Flujo de subida y cuota.** presign → valida reglas → limpieza perezosa (borra medios sin publicar de > 24 h y sin retry vigente; recalcula) → `used + bytes > R2_MAX_BYTES` → 409 con libre y quién retiene → si cabe, crea `SocialMedia` (reserva) y firma la subida. La reserva evita que dos subidas simultáneas rebasen el tope. confirm → `head` verifica peso real (corrige o rechaza si difiere), lee los primeros KB para dimensiones, valida proporción/ancho; si falla, borra y libera.

**Regla de borrado (`mediaDeletable`).** Se borra el archivo cuando todos los targets están `PUBLISHED`, o cuando todos están `PUBLISHED` o `FAILED` **definitivos** (`attempts ≥ 3` o fuera de la ventana de 7 días). No se borra con algún target `FAILED` con ventana abierta ni `CLAIMED`. Un post descartado antes de publicar borra al descartarse. Tras borrar quedan `permalink`, `externalPostId` y estado.

**Alertas.** Tras cada reserva y cada borrado: `pct = used / max`. Por cada umbral cruzado hacia arriba sin `StorageAlert` vigente → insertar (la restricción única hace segura la concurrencia) → notificación en el CRM + correo a `CONTACT_EMAIL` vía `sendEmail`. Si el uso baja más de 5 puntos bajo un umbral, ese aviso se marca `clearedAt` y puede volver a avisar si se cruza de nuevo (decisión del plan: evita que un solo aviso en la vida silencie para siempre; ver §7).

**Publicación (por target).** `updateMany` condicionado a `status IN (PENDING, FAILED) AND attempts<3` → `CLAIMED` con `claimToken`; si `count=0` se omite (cubre doble clic y reclamos). Instagram: crear contenedor con `image_url` → consultar `status_code` hasta `FINISHED` (máx. ~20 s) → `media_publish` → leer `permalink`. Facebook: publicar foto con `url`. Éxito → `PUBLISHED` + permalink. Error: 190/revocado → cuenta `RECONNECT_NEEDED`, target `FAILED` sin consumir intento; otro error → `FAILED`, `attempts+1`, mensaje legible. Si la red se cae **después** de enviar `media_publish`/foto, `outcomeUnknown=true` y el reintento pide confirmación explícita (spec: no republicar sin que la persona lo pida). Al terminar se recalcula el estado del post y se llama al `Reaper`.

**Desconexión y Meta.** `DELETE account` (OWNER/ADMIN) borra medios del almacenamiento, targets, posts huérfanos, auditoría ligada y la cuenta. `data-deletion`: valida firma → crea `DataDeletionRequest` → borra todo lo ligado a ese `metaUserId` → `COMPLETED` → responde `{url: <dominio>/eliminacion-de-datos?code=…, confirmation_code}`. `deauthorize`: valida firma → cuentas de ese `metaUserId` a `DISCONNECTED` y tokens vaciados.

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
12. **Dependencias nuevas:** SDK de S3 compatible (firmado de subidas) y lector de dimensiones de imagen. *Decisión abierta mínima:* confirmar tamaño de bundle al implementar; si el SDK completo pesa, usar una librería ligera de firmado.

## Aislamiento
`rsc` indica que `main` está abierto en este proyecto: el trabajo va directo en `main` sin rama propia, y no se hace push sin tu OK explícito.
