---
type: analysis
title: Análisis de consistencia — Social Hub, fase 1
description: Cruce de constitución, spec, plan y tareas del Social Hub fase 1 antes de implementar.
tags: [sdd, analysis, social-hub]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: social-hub-fase-1
---

# Análisis — Social Hub, fase 1

Artefactos leídos: [constitución](../constitution.md) v1.0.0 · [spec](../specs/social-hub-fase-1.md) (clarified) · [plan y tareas](../plans/social-hub-fase-1.md) (T001–T023). Solo informe: no se editó ninguno.

**GATE: PASS** (segunda ejecución, 2026-12-02) — 0 CRITICAL, 0 HIGH, 2 MEDIUM aceptados con condición, 4 LOW.

**Historial:** la primera ejecución dio BLOCKED (1 CRITICAL, 2 HIGH, 6 MEDIUM, 5 LOW). Tras las decisiones de la dueña (purgar archivos al borrar un cliente; usar la tabla de auditoría) se corrigieron spec, plan y tareas. Al re-cruzar apareció un defecto introducido por la propia corrección (T014 y T016 escribían auditoría con una función que definía T024, que depende de T014: orden circular) y se resolvió moviendo `audit` a T014. Estado de cada hallazgo:

| # | Estado | Cómo se cerró |
| --- | --- | --- |
| 1 CRITICAL | cerrado | Rutas de Meta movidas a `app/api/public/social/meta/*` (plan §2/§3, T011, T017) |
| 2 HIGH | cerrado en tareas; abierto en constitución | T011/T023: 0 fallos (703 pruebas) y tipos ≤ 52; enmendar las líneas base de la constitución es decisión de la dueña |
| 3 HIGH | cerrado | T024 `purgeClientMedia` en la ruta y en el MCP; AC22 en el spec; riesgo 13 |
| 4 MEDIUM | cerrado | `usage` ejecuta la limpieza (T010); T019 la verifica |
| 5 MEDIUM | cerrado | T016 crea `SOCIAL_ACCOUNT_RECONNECT` |
| 6 MEDIUM | tabla de auditoría cerrada (T014, T016, T017, T024; AC23); **abierto:** columnas y stubs adelantados para la fase 2 sin decisión de la dueña | aceptación consciente pendiente (ver abajo) |
| 7 MEDIUM | cerrado | Plan §0 (P11, P12, P13, P18, P21–P23) y T019 |
| 8 MEDIUM | cerrado | Interfaces añadidas a T010, T013, T014, T015, T017, T024 |
| 9 MEDIUM | cerrado | Regla de orden de despliegue en §0 |
| 10–12 LOW | abiertos, aceptables | AC de caption/contadores, nota de emojis en T002, ubicación de decisiones (P24) |
| 13, 14 LOW | cerrados | T020 comprueba tokens en todas las rutas; T023 usa `npm run build` |

**Abiertos que no bloquean:** (a) columnas adelantadas (`contentItemId`, `scheduledAt`, `nextCheckAt`, `claimToken`) y stubs (`getAccountMetrics`, `refreshToken`, `StorageProvider.list`): drift deliberado; basta tu aceptación; (b) enmienda de las líneas base de la constitución (P5: 4 fallos → 0, P7: 66 → 52 errores); (c) los LOW 10–12.

---

## Informe de la primera ejecución (histórico)

**GATE: BLOCKED** — 1 CRITICAL, 2 HIGH, 6 MEDIUM, 5 LOW.

Hechos medidos hoy (2026-12-02) para contrastar con lo escrito: `npm test` → 703 pruebas, **0 fallos**; `npx tsc --noEmit` → **52** errores. La constitución dice 4 fallos conocidos y 66 errores de tipos (línea base del 2026-11-06). Eslint no se midió.

## Mapa de cobertura (spec → plan → tareas)

| AC | Requisito (corto) | Sección del plan | Tareas | Estado |
| --- | --- | --- | --- | --- |
| AC1 | 3 páginas legales abiertas sin sesión, con pie | §2 acceso, §4 | T011, T012 | covered |
| AC2 | Privacidad con Uso Limitado, ARCO, revocar | §4 | T012 | covered |
| AC3 | Conectar IG + FB sin exponer tokens | §2, §4 | T006, T013, T020 | covered (tokens solo comprobados en `/accounts`, ver #13) |
| AC4 | Autorización cancelada | §5 | T006, T013 | covered |
| AC5 | No-admin sin «Desconectar» | §0, §3 | T014, T019, T020 | covered |
| AC6 | Admin desconecta y borra | §4 | T014 | covered (pero ver #3) |
| AC7 | Rechazo PNG / 9:16 con Instagram | §0, §4 | T003, T010 | covered |
| AC8 | Publicar imagen válida en IG y FB | §4 | T015, T016, T019 | covered |
| AC9 | Parcial sin borrar archivo | §4 | T005, T016 | covered |
| AC10 | Reintento solo de FB | §3, §4 | T016 | covered |
| AC11 | Todo publicado → archivo borrado | §4 | T005, T008, T016 | covered |
| AC12 | Limpieza de subidas > 24 h al abrir Social Hub o subir | §4 | T005, T010, T019 | covered tras la corrección (#4) |
| AC13 | Tope de 8 GB con libre y retenedores | §4 | T004, T009, T010 | covered |
| AC14 | Umbrales 70/85/95 sin repetir | §4 | T004, T009 | covered |
| AC15 | Descartar preparada borra archivo | §4 | T010 | covered |
| AC16 | Eliminación de Meta firmada | §4 | T007, T017, T018 | covered |
| AC17 | Firma inválida rechazada | §4 | T007, T017 | covered |
| AC18 | Desautorización | §4 | T007, T017 | covered |
| AC19 | Acceso revocado → no publica, avisa | §4 | T015, T016 | covered tras la corrección (#5) |
| AC20 | Visitante o sin acceso denegado | §2 | T011, T020 | covered |
| AC21 | Doble clic no duplica | §4 | T016 | covered |
| AC22 | Borrar un cliente de contenido purga sus archivos | §4 | T024 | covered (nuevo) |
| AC23 | Registro de auditoría | §4 | T014, T016, T017, T024 | covered (nuevo) |
| — | Columnas y firmas para la fase 2 | §3, §4 | T001 | DRIFT deliberado (#6) |
| — | Caption ≤ 2 200 y contadores por red | §0 | T019 | DRIFT (#10) |

## Hallazgos

| # | Sev. | Tipo | Artefacto A (ubicación) | Artefacto B (ubicación) | Conflicto | Resolver en |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **CRITICAL** | Constitución | Plan §2/§3: `POST /api/social/meta/data-deletion` y `/deauthorize` públicas; T011 y T017 | Constitución P11 y P18: solo `app/api/public/**`, `auth/**` y `oauth/**` pueden prescindir de sesión; P18 exige que lo público viva bajo `public/` | Las dos rutas públicas quedarían fuera de las carpetas exentas: violan P11 tal como están escritas | `plan` (mover a `app/api/public/social/meta/*` y ajustar T011/T017; las URLs se registran en la app de Meta, así que no cuesta nada elegirlas) |
| 2 | **HIGH** | Contradicción | Tareas T011 y T023: «las mismas 7 pruebas que ya fallaban en `main`» | Medición de hoy: 0 fallos en 703 pruebas; constitución P5/DoD: 4 fallos conocidos; P7: 66 errores de tipos vs 52 medidos | La comprobación acepta 7 rojos que hoy no existen: dejaría pasar regresiones. Y las dos líneas base de la constitución están viejas | `tasks` (T011/T023: «0 fallos» y tipos ≤ 52 sin errores nuevos en archivos tocados); `constitution` (enmendar líneas base; decisión tuya) |
| 3 | **HIGH** | Gap | Spec §Behaviour «Borrado» y «Desconectar y borrar datos»; Plan §4 (`SocialAccount`/`SocialMedia` con `contentClientId`) | Código existente: borrar un cliente de contenido hace `contentClient.delete` (`app/api/content/clients/[id]/route.ts:106` y la herramienta MCP `delete_content_client`) con cascada | Al borrar un cliente, la cascada elimina las filas de medios pero NO los objetos del bucket: el espacio real excede lo contado y el límite duro de 10 GB puede romperse sin aviso hasta que actúe la regla de 7 días | `plan` (qué ocurre al borrar un cliente: purgar el almacenamiento antes, o bloquear si hay medios) + `tasks` (tarea nueva con su comprobación) |
| 4 | MEDIUM | Ambigüedad | Spec AC12 y §Behaviour: la limpieza ocurre «al abrir Social Hub o subir un archivo» | T010: la limpieza vive en `presign`; T019: «abrir la página dispara la limpieza» sin ruta ni función que la haga | Ningún entregable implementa la limpieza al abrir la página; solo está probada en la subida | `tasks` (T010 expone la limpieza y `usage` la invoca; done-check) |
| 5 | MEDIUM | Gap | Spec §Behaviour «Tokens vencidos… se avisa» y AC19 | T015/T016: marcan `RECONNECT_NEEDED`; el tipo `SOCIAL_ACCOUNT_RECONNECT` se crea en T001 pero ninguna tarea crea la notificación | El aviso no se construiría | `tasks` (done-check de T016) |
| 6 | MEDIUM | Drift | Plan §4: `SocialAuditLog`, `contentItemId`, `scheduledAt`, `nextCheckAt`, `claimToken`; stubs `getAccountMetrics`, `refreshToken`, `StorageProvider.list` | Spec §Non-goals: programar, vincular pieza, métricas, reconciliación son fase 2/3; ninguna tarea escribe en `SocialAuditLog` | Tabla sin escritor ni requisito; columnas y stubs de fase 2 deliberados pero no pedidos por el spec | `plan`/`tasks`: o se asignan escrituras de auditoría (desconexión, eliminación de Meta, `outcomeUnknown`) o se quita la tabla; confirmar tú si aceptas las columnas adelantadas |
| 7 | MEDIUM | Constitución | Constitución P12, P13, P21, P22, P23 | Plan §0 y T019 no las llevan | Un implementador aislado no las vería: errores con `jsonFromUnknownError`, `take` en toda lista, tokens de `DESIGN.md`, teclado/foco/`role="status"`, 375 px | `plan` §0 y `tasks` T019 (done-check) |
| 8 | MEDIUM | Ambigüedad (portadores) | Plan §3, T010, T013, T014, T015, T017 | `tasks`: Interfaces solo en T003–T009 y T016 | T016 consume el contrato del proveedor que solo se define dentro de T016; T017 consume la cascada de T014 sin firma | `tasks` (bloques Interfaces) |
| 9 | MEDIUM | Constitución | P15: cada commit deja `main` desplegable en Vercel | Entrega en 5 tramos; T001 cambia el esquema antes de T002 | Un push con código que usa tablas aún no aplicadas rompe esas rutas en producción | `plan` (regla: ningún push de código que use las tablas antes de T002 aplicado) |
| 10 | LOW | Drift | Plan §0 (caption IG ≤ 2 200) y T019 (contadores) | Spec: sin criterio de aceptación | Regla y UI sin criterio que las respalde | `specify`/`clarify` (agregar AC) o aceptar como regla de la red |
| 11 | LOW | Trazabilidad | T002 traza a AC8 por los emojis | Spec: ningún criterio habla de emojis | Verificación de integridad sin criterio | `tasks` (nota) |
| 12 | LOW | Convención | Constitución P24: decisiones en `wiki/harness/decisions.md` | Spec y plan registran en `wiki/sdd/decisions.md` | Práctica de SDD distinta a la letra de P24 | `constitution` (aclarar) |
| 13 | LOW | Cobertura | Spec AC3: «ninguna respuesta del CRM contiene los tokens» | T013 comprueba solo `/accounts`; T020 no lo repite | Las demás rutas no tienen esa comprobación | `tasks` (T020) |
| 14 | LOW | Palabra | Constitución P9: `npm run build` | T023: `npx next build` | Mismo efecto, distinta orden | `tasks` |

**Nota:** el tipo de nivel de riesgo es coherente: máximo tier 2 en T006 y T021 (`rsc risk`), y las dos tareas de rutas públicas y permisos (T011, T017) llevan revisión humana por P19.

## Ruteo recomendado

- **`plan` (decide tú):** #1 mover las rutas públicas de Meta, #3 qué pasa al borrar un cliente de contenido, #6 `SocialAuditLog` y columnas adelantadas, #7 y #9 ampliar §0.
- **`tasks` (mecánico):** #2, #4, #5, #8, #11, #13, #14 y la tarea nueva de #3.
- **`constitution` (tuya):** #2 líneas base viejas y #12 ubicación de decisiones.
- **`clarify`/spec (opcional):** #10.

Con los CRITICAL/HIGH resueltos y re-ejecutado `analyze`, el gate pasa. Los MEDIUM/LOW pueden aceptarse conscientemente.
