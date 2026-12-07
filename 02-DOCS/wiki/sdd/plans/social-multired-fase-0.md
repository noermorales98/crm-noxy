---
type: plan
title: Plan — Social Hub, fase 0 multi-red (aislamiento y seguridad)
description: Plan técnico de la fase 0 — lista única de redes, guarda de red en un solo punto de despacho, filtros por red en los procesos que recorren cuentas, auditoría de lo omitido y UI que no asume Meta. Sin migraciones.
tags: [sdd, plan, social-hub, multi-red, seguridad]
timestamp: 2026-12-07T00:00:00Z
topic: sdd
slug: social-multired-fase-0
status: draft
---

# Plan — Social Hub, fase 0 multi-red

> Spec: [../specs/social-multired-fase-0.md](../specs/social-multired-fase-0.md) · Constitution: [../constitution.md](../constitution.md) · Status: draft
> Last updated: 2026-12-07

## 0. Global Constraints

Valores exactos que toda tarea hereda (el implementador y su revisor solo ven esto y su propia tarea).

- **Meta no cambia.** Facebook e Instagram producen las mismas salidas, textos, iconos, colores y estados que hoy. Cualquier diferencia observable para ellos es un hallazgo.
- **Sin migraciones ni cambios de `prisma/schema.prisma`.** Ni columnas, ni tablas, ni siquiera comentarios del esquema. Si una tarea parece necesitarlos: parar y mandar a la cola de decisiones.
- **Redes atendidas hoy:** exactamente `"FACEBOOK"` y `"INSTAGRAM"`, en mayúsculas. `"TIKTOK"` y `"YOUTUBE"` quedan declaradas pero **apagadas**. Cualquier otro valor (vacío, minúsculas, con espacios, desconocido) es no atendido. No se normaliza: falla cerrado.
- **Fallar cerrado.** Una red no atendida nunca recibe un valor de Meta por defecto (límite de texto 2200, reglas de formato, reconexión, enlace de perfil, icono de Facebook) ni se envía su token a ninguna API.
- **Línea base de calidad (constitución #5, #7, #8, #9):** `npm test` = 1337 pruebas, 0 fallos; `npx tsc --noEmit` y `npx eslint app src auth.ts auth.config.ts middleware.ts` no suben de su línea base; `npm run build` sin errores. Las pruebas de regresión de Meta se escriben **antes** del cambio y pasan sin modificarse después.
- **Cifrado de tokens intacto:** `token-vault.ts` / `secret-box.ts` / `TOKEN_ENC_KEY` no se tocan.
- **Aislamiento por organización (constitución #11)** en toda consulta nueva, y ninguna lista sin tope (#23): las consultas nuevas llevan `take`.
- **Errores (constitución #12):** sin tokens ni detalle interno en mensajes. Textos visibles en español (#13). Pantallas a 375 px sin scroll horizontal (#22).
- **Pruebas junto al código:** toda lógica nueva en `src/lib/` lleva `*.test.ts` al lado (#6), con `node --test` y fetch/base simulados.
- **Commits** en gitmoji + Conventional Commits en español, sin `Co-Authored-By` ni pie de IA (#14, #16). Locales; no push sin pedirlo. El código se hace en un worktree bajo `.worktrees/`.

## 1. Context & constraints

- Criterios que dan forma al diseño (spec §Acceptance, por su texto): revisión de acceso sin token ajeno, lote mixto, lote con cientos de cuentas ajenas, auditoría única, destino de red no atendida, cuenta ajena visible pero no usable, comprobación previa en producción, regresión de Meta, calidad y ausencia de migraciones.
- Hechos verificados en el código el 2026-12-04/07:
  - `SocialAccount.network` es `String @db.VarChar(32)`. No hay enum de base de datos.
  - `accountsToCheck` (`access-db.prisma.ts`) filtra solo por `status: CONNECTED` y ordena por `tokenCheckedAt`: una cuenta inerte nunca se marca y se quedaría al frente del lote. Eso **no ocurre** en métricas: `accountsToMeasure` ordena por `insightsCheckedAt` y `claim` lo marca antes de medir; aun así se filtra por red.
  - `server.ts` `accessCheck()` manda el token a `debug_token` de Meta sin mirar la red.
  - El publicador llama a `provider.start / publishStep / check / finish / remove` con `t.network`, sin comprobar que sea una red atendida. `provider` se arma en `server.ts` con `providers/meta.ts`.
  - `ui-rules.ts` usa `LIMIT[n] ?? 2200`; `NetworkIcon` pinta cualquier red ≠ Instagram como Facebook; `SocialAccounts` abre `facebook.com` y reconecta por Meta para cualquier red.
  - `disconnect.ts` **no llama a Meta**: desconectar una cuenta ajena ya funciona y no necesita cambios.
  - Los componentes TSX no tienen pruebas de renderizado en este repo: la lógica de pantalla debe vivir en funciones puras de `src/lib/social/` para poder probarla.
- Fuera de alcance (spec): interfaz común de proveedor, credenciales renovables, renovación concurrente, cuotas, borrado por proveedor, reportes por red, migraciones, activar redes, pantallas de «próximamente».

## 2. Architecture

```text
                     ┌────────────────────────────┐
                     │ networks.ts  (INTERNAL)     │  única fuente: redes declaradas,
                     │ isEnabled / label / visual  │  cuáles están encendidas, icono, reconexión
                     └──────────────┬─────────────┘
         ┌──────────────────────────┼───────────────────────────────┐
         v                          v                               v
 [ Filtros por red ]      [ withNetworkGuard(provider) ]     [ Reglas de pantalla ]
 accountsToCheck           envuelve el proveedor de Meta       ui-rules: límite, icono,
 accountsToMeasure         en server.ts (un solo punto)        reconexión, perfil, aviso
         │                          │                               │
         v                          v                               v
 AccessCheck / Collector   Publisher + Scheduler                SocialAccounts / Composer /
 (solo redes atendidas)    (start/step/check/finish/remove)     NetworkIcon (consumen lo anterior)

 [ network-audit (job diario) ] --lee cuentas no atendidas--> SocialAuditLog  (1 entrada por cuenta)
```

- **`networks.ts`** (interno, puro) — fuente única: redes declaradas, cuáles están encendidas, su etiqueta, su aspecto visual y si tienen flujo de reconexión. Sustituye las uniones sueltas `"INSTAGRAM" | "FACEBOOK"`.
- **Filtros por red** (interno) — las consultas que recorren cuentas pasan solo las redes encendidas, de modo que ni un token ajeno ni una cuenta inerte llegan al proceso.
- **`withNetworkGuard`** (interno) — envuelve el proveedor de Meta con la misma interfaz. Para una red encendida delega; para una no encendida **no llama a nada** y devuelve un fallo permanente con mensaje en español. Se aplica una sola vez, donde se construye el publicador.
- **Reglas de pantalla** (internas, puras) — límite de texto, bloqueo del compositor, icono, enlace de reconexión y de perfil, y aviso de cuenta no disponible. Los componentes solo las consumen.
- **`network-audit`** (interno, job diario) — registra una vez por cuenta las cuentas de redes no atendidas, para que el equipo las vea sin inundar la auditoría.
- **`SocialAuditLog`**, **proveedor de Meta** — existentes; no cambian de estructura.

**Decisión principal:** la guarda de red vive en **un solo punto de despacho** que envuelve al proveedor, y no repartida en cada llamada del publicador. *Por qué:* el publicador llama al proveedor desde cinco sitios (`start`, `publishStep`, `check`, `finish`, `remove`) y la constitución exige no añadir riesgo a Meta en producción; un envoltorio con la misma interfaz cubre los cinco con un cambio, y una llamada nueva futura queda protegida sin acordarse. *Alternativa descartada:* comprobar `isEnabled` dentro de `runTarget` y de cada rama (más cambios sobre el código de Meta ya probado, y se olvida fácil). *Alternativa descartada:* la interfaz de proveedor completa de la tarea 2 del prompt original — pospuesta por la dueña a la fase de YouTube.

**Segunda decisión:** el filtro por red va **en la consulta**, no en el bucle (spec §Clarifications). *Por qué:* `accountsToCheck` ordena por última revisión y toma un número fijo; una cuenta inerte nunca avanza y desplazaría a las de Meta.

## 3. Interfaces & contracts

```text
networks.ts  (puro)
  DECLARED_NETWORKS: readonly ["FACEBOOK","INSTAGRAM","TIKTOK","YOUTUBE"]
  ENABLED_NETWORKS:  readonly ["FACEBOOK","INSTAGRAM"]
  type Network        = declarada          type EnabledNetwork = encendida
  isEnabled(n: unknown) -> n is EnabledNetwork      // coincidencia exacta; vacío/minúsculas/otro -> false
  networkLabel(n: string) -> string                 // "Facebook" | "Instagram" | "Red no disponible"
  networkVisual(n: string) -> { tone: "facebook"|"instagram"|"neutral" }
  reconnectHref(n: string, clientId: string) -> string | null   // Meta -> /api/social/connect/meta?clientId=…; resto -> null
  profileHref(n: string, name: string) -> string | null         // IG/FB como hoy; resto -> null
  invariant: ENABLED_NETWORKS ⊆ DECLARED_NETWORKS; añadir una red a DECLARED no la enciende

withNetworkGuard(inner: PublisherProvider) -> PublisherProvider      // misma interfaz que el proveedor
  start/publishStep/check/finish(target, …):
     isEnabled(target.network) -> delega a inner
     si no -> { ok:false | state:"FAILED", reason:"Red no disponible: no se publica en <red>.",
                retriable:false, outcomeUnknown:false, reconnect:false }   // permanente, sin llamada
  remove(target, id):
     isEnabled -> delega ; si no -> { ok:false, reason:"Red no disponible…", retriable:false, reconnect:false }
  invariant: para una red no encendida, `inner` no se invoca nunca (ni lee el token)

AccessDb.accountsToCheck(cutoff, limit)    precondición nueva: where network IN ENABLED_NETWORKS
MetricsDb.accountsToMeasure(…)             precondición nueva: where network IN ENABLED_NETWORKS

network-audit job
  run() -> { audited: number, already: number, remaining: boolean }
  - lee cuentas (cualquier estado) cuya red NO está encendida, con tope (200) y por organización
  - por cada una: si no existe ya una entrada (organizationId, event="NETWORK_UNAVAILABLE", targetId=accountId) -> crea una
  - no cambia el estado de la cuenta, no notifica, no llama a ninguna API
  - detail: { accountId, network, name }  (sin token; pasa por `scrub`)

Publisher.create / MediaService.{precheck,presign,confirm}
  - si alguna cuenta elegida tiene red no encendida -> 422 { code:"network", message:"Red no disponible: …" }
    antes de validar formato (no se castea una red ajena a FormatNetwork)

ui-rules
  limitOf(n) -> number        // FB/IG como hoy; red no encendida -> 0 (nunca 2200)
  captionLimit(nets) -> number
  composerBlock(...)          // si alguna red no está encendida -> "Red no disponible: quita esa cuenta."
  accountNote(account) -> { label: string|null, canReconnect: boolean, canOpenProfile: boolean, canPick: boolean }
```

`AuditEvent` gana un valor nuevo, `NETWORK_UNAVAILABLE`. La columna `event` es `VarChar(64)` sin restricción en base de datos: no requiere migración.

## 4. Data model & flow

**Entidades:** ninguna nueva. `SocialAccount` (existente, `network` String), `SocialAuditLog` (existente, una fila por cuenta no atendida con `event="NETWORK_UNAVAILABLE"` y `targetId=accountId`, igual que `ACCESS_EXPIRED` ya usa `targetId` para la cuenta).

**Flujo principal — revisión diaria de acceso con una cuenta ajena en la base**

1. El cron llama a `accessCheck()` → `accountsToCheck` devuelve solo cuentas FACEBOOK/INSTAGRAM (la ajena no entra).
2. Meta se procesa exactamente como hoy.
3. Aparte, el job `network-audit` (colgado de `DailyJobs`, una vez al día) lee las cuentas no atendidas, comprueba si ya tienen entrada y, si no, la crea.
4. El equipo ve la entrada en la auditoría; la cuenta aparece en el Social Hub como «Red no disponible».

**Flujo — destino programado de una red no encendida**

1. `Scheduler` reclama el post → `Publisher.publish` → `runTarget` → `claimTarget`.
2. `provider.start/publishStep` (envuelto) devuelve fallo permanente sin llamada de red.
3. `settle` lo cierra como `FAILED` con `failKind: PERMANENT` y `attempts = MAX`: no entra en `dueTargets` (solo reintenta `TRANSIENT`).
4. `finalize` deja el post en `FAILED`/`PARTIAL` según corresponda.

- **Límites de consistencia:** la auditoría puede fallar sin afectar a nada más (se registra y se sigue, como en `AccessCheck`). La deduplicación es por consulta previa: dos ejecuciones simultáneas pueden duplicar una entrada en una carrera rara; `DailyJobs` ya reclama la marca antes de correr, que lo evita en la práctica.
- **Impacto de migración:** **ninguno**.

## 5. Testing strategy

| Acceptance criterion (spec) | Level | Asserts | Fakes / mocks |
| --- | --- | --- | --- |
| Revisión de acceso: sin llamada a Meta con token ajeno | unit | `AccessCheck` con `AccessDb` simulado que respeta el filtro; `debug` espía: 0 llamadas con la cuenta ajena. Más una prueba del **contrato de consulta**: el `where` de `prismaAccessDb.accountsToCheck` contiene `network: { in: ENABLED }` | `AccessDb`, `debug`; cliente Prisma simulado que captura el `where` |
| Lote mixto: Meta se procesa igual | unit | lote con FB, IG y ajena: FB/IG se procesan igual que antes; la ajena no cuenta ni se marca; métricas igual | `AccessDb`, `MetricsDb`, `insights` simulados |
| Red no declarada o apagada: rechazada al publicar, programar, validar formato o limitar texto | unit | `Publisher.create` y `MediaService` devuelven 422 `network`; `limitOf` = 0 y `composerBlock` bloquea; `validateFormat` no recibe la red | `PublisherDb`, storage simulados |
| Cientos de cuentas ajenas + pocas de Meta: el lote no se desplaza | unit | con 300 cuentas ajenas y 3 de Meta, el lote contiene las 3 de Meta | `AccessDb` en memoria con el mismo orden y `take` que el real |
| Auditoría: una sola entrada por cuenta | unit | `network-audit` corrido 3 veces sobre la misma cuenta deja 1 entrada; una cuenta nueva suma 1; ninguna llamada de red | `AuditSink` y lector de cuentas en memoria |
| Destino de red no atendida: publicar, cron y borrar sin llamada a Meta | unit | `runTarget` con destino ajeno: `provider` interno 0 llamadas, destino `FAILED` + `PERMANENT`, **no** aparece en `dueTargets`; `deletePost`: sin llamada a Meta y 409 por ese destino | `PublisherDb`, proveedor interno espía |
| Cuenta ajena visible, desconectable y no elegible; sin reconectar de Meta | unit (reglas puras) | `accountNote` de una ajena: `label`, `canReconnect=false`, `canOpenProfile=false`, `canPick=false`; `networkVisual` neutral; el filtro del compositor excluye la ajena | ninguno (puro) |
| Comprobación previa: no hay cuentas ajenas en producción | verificación manual | consulta de solo lectura `SELECT network, COUNT(*) FROM SocialAccount GROUP BY network` registrada en el archivo de verificación | base de producción real (solo lectura) |
| Regresión de Meta con pruebas escritas antes | unit | pruebas de caracterización escritas **antes** del cambio (límites 2200/63206, `captionLimit`, `NETWORK_LABEL`, selección de `accountsToCheck`, `networkVisual` FB/IG, `reconnectHref`, `profileHref`) y que pasan igual después | las mismas |
| Calidad: test, tsc, eslint, build | gate | `npm test`, `tsc`, `eslint`, `build` | — |
| Diff sin migraciones ni cambios de esquema | gate | `git diff --stat` del rango no toca `prisma/` | — |

- **Línea del e2e:** no hay e2e automatizado. La referencia visual se comprueba a mano con capturas del Social Hub (antes/después) en `02-DOCS/wiki/sdd/verifications/social-multired-fase-0-<fecha>.md`, porque el repo no prueba el render de TSX.
- **Lo que no puede ser simulado:** el filtro real de la consulta. Se prueba capturando el `where` que se envía a Prisma, y se comprueba una vez con la base de desarrollo si hay acceso. El contenido de la consulta, no un duplicado en memoria, es lo que importa (un filtro que solo existe en el mock no protege nada).
- **Pruebas de «puede fallar»:** cada prueba de guarda se escribe primero rota (sin el filtro/guarda debe fallar) y se verifica que falla antes de ponerla verde.

## 6. Sequencing & dependencies

1. **Pruebas de caracterización de Meta** — depende de: ninguna — serial. Se escriben y deben pasar sobre el código actual.
2. **`networks.ts` + pruebas** — depende de #1 — serial. Fuente única, sin consumidores todavía.
3. **Filtro por red en `accountsToCheck` y `accountsToMeasure`** + prueba de contrato del `where` y del lote — depende de #2 — paralelizable con #4 y #6.
4. **`withNetworkGuard` + montaje en `server.ts`** + pruebas de publicador, programación y borrado — depende de #2 — paralelizable con #3 y #6.
5. **Rechazo en `Publisher.create` y `MediaService`** (422 `network`) — depende de #2 y #4 — serial.
6. **Reglas de pantalla en `ui-rules` y funciones puras (`accountNote`, `limitOf`, `composerBlock`)** — depende de #2 — paralelizable con #3 y #4.
7. **Componentes: `NetworkIcon`, `SocialAccounts`, `SocialComposer`, lista de estado de métricas** consumen las reglas — depende de #6 — serial.
8. **Job `network-audit`** + evento `NETWORK_UNAVAILABLE` + alta en `DailyJobs` — depende de #2 — paralelizable con #3–#7.
9. **Verificación:** calidad (`test/tsc/eslint/build`), capturas antes/después, consulta de producción — depende de #1–#8 — serial.

- **Candidatos a paralelo (alcance disjunto):** #3, #4, #6, #8.
- **Orden fijo:** #1 primero, porque sin caracterización no hay forma de probar que Meta no cambió. #2 antes que todo consumidor. #7 después de #6 porque los componentes no se prueban sin sus reglas puras. #9 al final y antes de cualquier push.

## 7. Risks & open decisions

1. **Un cambio silencioso en Meta** (más probable). *Disparador:* al reapuntar tipos `FormatNetwork`/`SocialNetwork`/`Network` a `EnabledNetwork` o al tocar `ui-rules`. *Impacto:* publicar o medir distinto en producción. *Mitigación:* tarea #1 primero; cambios de tipos mecánicos; diff de las salidas de las pruebas de caracterización; capturas.
2. **Un filtro que solo existe en el mock.** *Disparador:* probar la consulta con una base simulada que ya trae el filtro. *Impacto:* la fuga sigue abierta con pruebas en verde. *Mitigación:* la prueba captura el `where` real de `prismaAccessDb`, y se corre una vez contra la base de desarrollo si es posible.
3. **El envoltorio no cubre una vía nueva del proveedor.** *Disparador:* alguien añade un método al proveedor y olvida el envoltorio. *Impacto:* esa llamada saltaría la guarda. *Mitigación:* el envoltorio se implementa sobre la **interfaz completa** (el compilador exige cada método) y hay una prueba que enumera los métodos del proveedor y falla si el envoltorio no los cubre.
4. **La auditoría crece.** *Disparador:* muchas cuentas ajenas. *Impacto:* ruido. *Mitigación:* una entrada por cuenta, tope de 200 por pasada. Si hubiera más de 200 cuentas ajenas, el job reporta `remaining` y sigue al día siguiente (no ocurre hoy: no hay ninguna).
5. **Hay cuentas ajenas en producción que nadie sabe.** *Disparador:* la suposición validada de la dueña falla. *Impacto:* el filtro las dejaría sin revisión de acceso. *Mitigación:* la consulta previa al despliegue (criterio #8) es **condición de despliegue**; sin ese registro no se hace push.
6. **El «icono neutro» no cabe en los tokens de diseño.** *Impacto:* inconsistencia visual. *Mitigación:* usar tokens existentes (`bg-surface-*`, `text-text-secondary`); sin color nuevo.
7. **Dos sesiones sobre la misma carpeta.** *Mitigación:* implementar en un worktree de `.worktrees/`; no tocar `.claude/settings.json`, `.gitignore`, `.rsc.json`.

**Decisiones abiertas:** ninguna que bloquee. Por registrar en `decisions.md`: guarda por envoltorio y no por interfaz completa; coincidencia exacta de nombres de red (sin normalizar).

**Rollback:** la fase no toca esquema ni datos. Revertir los commits restaura el comportamiento anterior sin pasos adicionales; las entradas `NETWORK_UNAVAILABLE` de auditoría que hubieran quedado son inocuas y pueden ignorarse.
