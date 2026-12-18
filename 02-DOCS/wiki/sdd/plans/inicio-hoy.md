---
type: plan
title: Plan — Inicio guía: franja «Hoy»
description: Plan técnico de la franja «Hoy» y de la franja de cifras en Inicio — componentes, contratos, datos, pruebas y riesgos.
tags: [sdd, plan, inicio]
timestamp: 2026-12-18T18:00:00Z
topic: sdd
slug: inicio-hoy
branch: inicio-hoy
status: approved
---

# Plan — Inicio guía: franja «Hoy»

> Spec: [../specs/inicio-hoy.md](../specs/inicio-hoy.md) · Constitution: [../constitution.md](../constitution.md) · Status: approved (por la dueña, 2026-12-18: «Aprobado, implementa»)
> Last updated: 2026-12-18 (corregido tras analyze: F2–F18) · Rama/worktree: `inicio-hoy` (`.worktrees/inicio-hoy`)

## 0. Global Constraints

- **Stack:** Next.js App Router + React + TypeScript + Prisma/MySQL (constitución). Sin dependencias nuevas.
- **Comprobaciones (constitución 7–9):** `npx tsc --noEmit` ≤ 52 errores y ninguno nuevo en archivos tocados; `npx eslint app src auth.ts auth.config.ts middleware.ts` ≤ 572 errores y ninguno nuevo en archivos tocados; `npm run build` sin errores al cerrar.
- **Rutas API (constitución 12, 20):** entrada validada con zod; errores con `jsonFromUnknownError`.
- **Tests:** `npm test` = `node --test 'src/**/*.test.ts'`. El repo no prueba render de TSX: la lógica va en funciones puras con su `*.test.ts` (decisión 2026-12-07).
- **Sin migraciones.** Ni tablas ni columnas ni valores de enum nuevos. La actividad «Seguimiento hecho» usa el `ActivityType` existente `NOTA` con descripción literal `Seguimiento hecho`.
- **Diseño (`DESIGN.md`):** cifras en una franja dividida (`StatStrip`), sin tarjetas anidadas, sin sombra en reposo, acento saturado ≤ ~10%, Open Sauce Two, texto funcional ≥ 12px, color nunca como única señal, tokens (sin hex nuevos), movimiento solo dentro de `prefers-reduced-motion: no-preference`, controles de `src/components/ui` (`Button`, `buttonClass`, `DataList`, `StatStrip`, `EmptyState`, `Enter`).
- **Accesibilidad (PRODUCT.md, constitución 21):** WCAG 2.2 AA; todo alcanzable con teclado y foco visible; objetivos táctiles ≥ 44px en móvil; avisos de estado con `role="status"`; nombres accesibles legibles (no concatenados).
- **Permisos:** módulos de `src/lib/permissions.ts`. Inicio ya exige `crm`. Filas de contenido solo con `content`. El CRM no distingue ver/editar por módulo: «puede editar el módulo» = tiene el permiso del módulo.
- **«Hoy»:** se calcula en la zona horaria de la organización (`Organization.timezone`, por defecto `America/Cancun`).
- **Tope:** 5 filas visibles en «Hoy».
- **Copy:** español, minúscula salvo la primera palabra; «Seguimiento», no «Follow-up».
- **Autoría:** commits de la persona responsable, sin trailer de IA.

## 1. Context & constraints

- Criterios que dan forma al diseño: spec §Acceptance 1 (orden y posición), 3 (solo mis tareas), 4 (permiso de contenido), 5 (tope y «Ver N más»), 6–9 (marcar hecho / deshacer), 10 (retirado), 11 (vacío), 12 (fallo parcial), 13 (teclado), 14–16 (franja de cifras y personalización).
- Hechos del código que fijan el diseño:
  - `app/page.tsx` cachea los datos del panel con la clave `dashboard-data:<organizationId>:<keys>`, **compartida por toda la organización**. «Hoy» es distinto por persona: no puede vivir en esa caché.
  - Solo `Task` tiene responsable (`assignedToId`). `Deal` (`followUpAt`, `isArchived`), `ContentItem` (`date` a medianoche UTC, `publishStatus`, `clientId`) y `Appointment` (`startTime`, `endTime`, `status`) son de la organización.
  - Ya existen: `PATCH /api/tasks` con `{ id, isCompleted }` (crea `ProjectActivity` al completar si la tarea es de un proyecto); `useToast().addToast(msg, type, { label, onClick })` con acción y 6 s de duración; `StatStrip` (rejilla 2/4 columnas con divisores); `sidebar-insights.ts` con las mismas definiciones de vencido.
  - Definiciones (todas con «hoy» = día en la zona horaria de la organización):
  - **seguimiento** = deal no archivado, etapa ni ganada ni perdida, con `followUpAt`; *vencido* si su día < hoy, *de hoy* si su día = hoy (aunque la hora ya haya pasado).
  - **tarea** = asignada a quien mira, sin completar, con `dueDate`; *vencida* si su día < hoy, *de hoy* si su día = hoy. Sin fecha: no entra.
  - **contenido atrasado** = `publishStatus ≠ "subido"` y `date` (día, medianoche UTC) < hoy.
  - **cita de hoy** = `status ≠ "CANCELLED"`, `startTime` cae hoy y `endTime ≥ ahora` (mismo filtro de canceladas que `app/api/appointments`).
- Fuera de alcance (spec): responsables nuevos, Inicio por rol, personalizar en móvil, arreglos técnicos del audit que no toquen estas piezas, acciones distintas de «marcar hecho», notificaciones.

## 2. Architecture

```text
app/page.tsx (servidor)
  ├─ loadToday(org, user, permisos, now) ──► Prisma (4 consultas acotadas, por separado)
  │        └─ buildToday(fuentes, now, tz) ─ puro ─► TodayModel
  ├─ fetchDashboardData(keys…)  (igual que hoy, caché por organización)
  └─► DashboardCustomizer (cliente)
         ├─ PageHeader (titular + fecha; sin frase de estado)
         ├─ TodayStrip(model) ──► PATCH /api/tasks            (tarea hecha / deshacer)
         │                    └─► POST /api/deals/[id]/follow-up (seguimiento hecho / deshacer)
         ├─ StatStrip(cifras = widgets kind "stat", en su orden)
         └─ DashboardGrid(resto de widgets) + WidgetPicker
```

- **`src/lib/today.ts`** (interno, puro) — decide qué filas entran, su orden, el tope de 5, los «Ver N más» y el estado vacío. Sin red ni DOM.
- **`src/lib/today-data.ts`** (interno, servidor) — `loadToday`: lanza las cuatro consultas por separado (`Promise.allSettled`), cada una acotada (`take: 6` + `count`), y entrega fuentes + errores a `buildToday`.
- **`POST /api/deals/[id]/follow-up`** (interno) — completa o deshace un seguimiento en una transacción.
- **`TodayStrip`** (interno, cliente) — pinta el modelo, ejecuta marcar hecho con actualización optimista, ofrece «Deshacer» y anuncia en una región `role="status"` propia.
- **`dashboard-layout.ts`** (interno, puro) — separa los widgets en cifras y resto conservando el orden, y vuelve a unirlos tras reordenar.
- **`StatStrip`** (existente) — gana `href` opcional por cifra y nombre accesible legible.

**Decisión principal:** «Hoy» se carga **fuera** de `fetchDashboardData` y **sin ninguna caché** (ni `withDbFallback` ni copia de reserva). Motivo: la caché del panel es por organización (mostraría tareas ajenas) y su copia de reserva sirve datos de hasta 1 h cuando la BD cae, con acciones que ya no valdrían. «Hoy» siempre es fresco o no se muestra. Alternativas descartadas: una clave por persona en `withDbFallback` (sigue sirviendo copias viejas con «Marcar hecho» activo) y añadir `userId` a la clave de todo el panel.

## 3. Interfaces & contracts

```text
buildToday(input: {
  now: Date, timeZone: string,
  tasks?: TaskSrc[],          // mías, sin completar, con fecha ≤ fin de hoy
  followUps?: FollowUpSrc[],  // org, followUpAt ≤ fin de hoy
  content?: ContentSrc[],     // org, atrasadas (date < hoy)
  appointments?: ApptSrc[],   // org, hoy, endTime ≥ now
  totals: { tasks, followUps, content, appointments },  // recuentos completos de cada fuente
  failed: SourceKey[],        // fuentes que no cargaron
  nextAppointment?: ApptSrc,  // próxima cita futura, para el estado vacío
}) -> TodayModel
TodayModel = {
  rows: TodayRow[]  (≤ 5),
  more: { source, href, label, count }[]   // solo fuentes con filas ocultas; Σcount = total − visibles
  empty: boolean,                          // sin filas y sin fuentes fallidas
  nextAppointment?: { title, when, href },
  failed: { source, label }[],
}
TodayRow = { key, source: "task"|"followUp"|"content"|"appointment", id, title, when: string,
             overdue: boolean, sortAt: Date, href, canComplete: boolean }
  - `dayKey` = día del elemento en la zona de la organización (el contenido usa su día UTC tal cual);
    orden: primero overdue por `dayKey` asc; luego de hoy: citas por hora, después el resto;
    empate → orden fijo de fuente (task, followUp, content, appointment), después id
  - `when` en texto («vence ayer», «atrasada 2 d», «12:00», «hoy»), calculado en `timeZone`
  - canComplete = source ∈ {task, followUp} (el CRM no separa ver/editar; criterio retirado en la spec)
  - `title` se pinta recortado; el nombre accesible de la fila lleva el título completo
  - una fuente ausente (sin permiso) no aparece ni en rows ni en more

loadToday(ctx: { organizationId, userId, role, permissions, now }) -> TodayModel
  - fuentes sin permiso no se consultan (content requiere "content")
  - cada consulta: findMany take 6 (orden de urgencia) + count; ninguna trae todas las filas
  - una consulta que falla → su fuente en `failed`; las demás siguen
  - si **todas las consultas lanzadas** fallan con error de BD no disponible (`isDbUnavailableError`) → lanza; `app/page.tsx` lo captura sin `withDbFallback`,
    marca `dbDegraded` y pasa `today = null`; «Hoy» se pinta como «No se pudo cargar Hoy» **sin** filas ni acciones

POST /api/deals/[id]/follow-up  body (zod, unión por `action`): { action: "complete" }
  -> 200 { previousFollowUpAt: string|null, activityId: string }
  -> 404 deal no es de la organización · 409 el deal no tiene seguimiento · 401/403 sin sesión o sin "crm"
  - transacción: followUpAt := null + ActivityLog(type NOTA, description "Seguimiento hecho", createdById)
  - followUpNotifiedAt no se toca (deshacer no repite el aviso de WhatsApp)
POST /api/deals/[id]/follow-up  body: { action: "undo", previousFollowUpAt, activityId }
  -> 200 {} · 404 deal o actividad ajenos a la organización/deal
  - transacción: followUpAt := previousFollowUpAt + borrar esa ActivityLog (solo si es del deal y de la org,
    de tipo NOTA, con descripción «Seguimiento hecho» y creada hace ≤ 10 min; si no, 404 y no se toca la fecha)
  - errores → `jsonFromUnknownError`

PATCH /api/tasks { id, isCompleted: true|false }   (existente, sin cambios)

mergeWidgets(stats: string[], others: string[]) -> string[]                   // [...stats, ...others]
WidgetDefinition += kind?: "stat", stat?: (data) => StatItem
  // los 22 widgets que hoy pintan KpiWidget: appointments_upcoming campaigns_active client_mrr
  // client_payments_pending closing_rate companies_total contacts_new contacts_total
  // content_calendars_active content_due_today content_pending_month followups_overdue open_quotes
  // payments_pending pipeline_value projects_active quotes_unlinked_paid revenue_month
  // sales_lost_month sales_won_month tasks_pending vault_clients
StatItem += href?: string        // la celda es un enlace con nombre «<etiqueta>: <valor>»
StatStrip: la etiqueta se ve completa (salta de línea, sin `truncate`)
splitWidgets(ids: string[], map: Record<string, WidgetDefinition>) -> { stats: string[], others: string[] }   // orden relativo intacto
```

## 4. Data model & flow

**Entidades:** sin cambios de esquema. Lee `Task`, `Deal`, `ContentItem` (+ `ContentClient.name`), `Appointment` (+ `AppointmentType.name`, `Contact`); escribe `Task.isCompleted`, `Deal.followUpAt`, `ActivityLog`.

**Destinos de cada fila:**
- tarea → `/tasks?task=<id>` (la pantalla de Tareas resalta y desplaza a esa tarea; hoy no admite enlace directo)
- seguimiento → `/pipeline/<dealId>`
- contenido → `/contenido/<clientId>` (calendario del cliente; aprobado en la spec tras analyze)
- cita → `/appointments/<id>`

**Flujo principal (spec §Acceptance 1):**
1. `app/page.tsx` resuelve sesión, permisos y `now`; en paralelo lanza `loadToday` (sin caché; error de BD → `today = null` + `dbDegraded`) y `fetchDashboardData` (como hoy).
2. `loadToday` lee la zona horaria de la organización, calcula «fin de hoy» y «inicio de hoy», hace las consultas acotadas y llama a `buildToday`.
3. `DashboardCustomizer` recibe `today` y lo pasa a `TodayStrip`, debajo de `PageHeader`; el saludo ya no pinta `status`.
4. «Marcar hecho» en una tarea: la fila sale (optimista) → `PATCH /api/tasks` → la región propia de «Hoy» con `role="status"` muestra «Tarea hecha» y un botón «Deshacer» alcanzable con teclado durante 6 s (el aviso visual de `useToast` sale **sin** acción, para no duplicar «Deshacer» ni el anuncio). **Esta región es la que cumple AC6.** Error → la fila vuelve y la región dice «No se guardó».
5. «Deshacer» → `PATCH /api/tasks { isCompleted: false }` (o `follow-up undo`) → la fila vuelve a su sitio.

- Consistencia: completar/deshacer un seguimiento es una transacción. Completar una tarea usa la misma ruta que la pantalla de Tareas (mismo estado final, criterio «deja el elemento en el mismo estado»).
- `greetingSummary` y `upcomingAppointments` dejan de ser claves obligatorias del panel (el saludo ya no las necesita; el estado vacío usa `nextAppointment` de `loadToday`). Siguen cargándose si un widget las pide.

## 5. Testing strategy

| Criterio (spec) | Nivel | Qué asegura | Falsea |
| --- | --- | --- | --- |
| #1 orden y posición | unit (`today.test.ts`) + captura | vencidas por antigüedad, después contenido, después cita; franja antes de cifras | fuentes en memoria; reloj fijo |
| #2 saludo sin frase | captura + lectura del DOM | titular y fecha presentes; frase de estado ausente | — |
| #3 solo mis tareas | unit de la consulta (función que arma el filtro) | el filtro de tareas incluye `assignedToId = userId` | — |
| #4 sin permiso de contenido | unit (`loadToday` con fuentes inyectadas) + unit `buildToday` | sin filas ni «Ver más» de contenido | Prisma sustituido por funciones inyectadas |
| #5 tope 5 + Σ más = 3 | unit | 5 filas; `more` suma 3 | — |
| #6–7 tarea hecha / deshacer | navegador (cuenta de prueba) | fila sale, aviso `role="status"`, Tareas la muestra completada; deshacer la devuelve | — (BD real local) |
| #8–9 seguimiento hecho / deshacer | unit de la función pura de la ruta + navegador | `followUpAt` nulo + actividad; deshacer restaura fecha y borra la actividad | Prisma inyectado en la unit |
| #10 (retirado) | — | — | — |
| #11 vacío | unit | `empty` y `nextAppointment` | — |
| #12 fallo parcial | unit | fuente en `failed`, resto presente | una fuente que lanza |
| #13 teclado | recorrido manual anotado | Tab: filas y «Marcar hecho» antes que cifras, foco visible | — |
| #14–16 cifras | unit (`dashboard-layout.test.ts`) + captura | split/merge conserva orden; sin franja vacía | — |

- La línea e2e es el navegador del panel con la cuenta de pruebas local: el repo no tiene e2e automatizado y no se añade uno en este cambio.
- Verificación final: capturas a 1440×900 y 375×812 frente al boceto de la spec, y `/impeccable critique` de Inicio con F1, F2 y F3 en `fixed`.

## 6. Sequencing & dependencies

1. Modelo puro `buildToday` + tests — depende de: nada — paralelo con 3 y 5.
2. `loadToday` (consultas acotadas, permisos, fallo parcial, sin caché) + tests de filtros — depende de: 1.
3. Ruta `POST /api/deals/[id]/follow-up` (complete/undo) con lógica pura testeada — depende de: nada — paralelo.
4. `TodayStrip` + integración en `DashboardCustomizer` y `app/page.tsx` (quita la frase de estado y las claves obligatorias del saludo) — depende de: 1, 2, 3.
5. Enlace directo `/tasks?task=<id>` (resaltar y desplazar) — depende de: nada — paralelo.
6. `kind: "stat"` en los KPI + `StatStrip` con `href` + `splitWidgets/mergeWidgets` + render en vista — depende de: nada — paralelo con 1–5, toca `dashboardWidgets.tsx`, `StatStrip.tsx`, `DashboardGrid.tsx`.
7. Modo edición con dos grupos (Cifras / Widgets) reordenables por separado; guardar solo tras una acción del usuario (corrige el guardado en cada carga) — depende de: 6.
8. Verificación: capturas, teclado, critique — depende de: 4, 5, 7.

- Orden duro: 4 integra a 1–3; 7 parte del render de 6. 6 y 4 tocan `DashboardCustomizer.tsx`: no se paralelizan entre sí.

## 7. Risks & open decisions

1. **Caché compartida (alto).** *Disparo:* meter «Hoy» en `fetchDashboardData`. *Impacto:* una persona ve tareas de otra. *Mitigación:* carga separada y sin caché; test que comprueba que `loadToday` no pasa por `withDbFallback` y que el filtro de tareas lleva `userId`.
2. **Accesibilidad del aviso (medio).** *Disparo:* el aviso de `sileo` no expone `role="status"` o su botón no es alcanzable con teclado. *Mitigación:* decidido: «Deshacer» vive siempre en la región propia `role="status"` de «Hoy»; el toast es solo refuerzo visual. Se recorre con teclado en T010.
3. **Deshacer tras recargar (bajo).** Deshacer vive en memoria del navegador; si se recarga en esos 6 s se pierde. Aceptado: es el mismo patrón que el resto del CRM.
4. **Tarea de proyecto (bajo).** Completar crea una `ProjectActivity`; deshacer no la borra, igual que en la pantalla de Tareas. Se respeta el criterio «mismo estado que en su pantalla».
5. **Reordenar en edición (medio).** Unir `[...cifras, ...resto]` cambia el array guardado aunque no el orden visible. Si el guardado se dispara al montar (pasa con StrictMode), ese array reordenado se escribiría sin que nadie edite. *Mitigación:* test de split/merge y guardar solo tras una acción del usuario; por eso T009 incluye ese cambio y no es un arreglo aparte.
6. **Enlace a contenido (bajo).** `/contenido/<clientId>` abre el calendario del cliente; aprobado por la dueña tras analyze.
7. **Deep link de tareas (bajo).** La pantalla de Tareas no admite hoy `?task=`; el paso 5 lo añade sin cambiar su comportamiento por defecto.

**Decisiones abiertas:** ninguna bloqueante. Se registran en `decisions.md`: carga separada de «Hoy»; `NOTA` + «Seguimiento hecho» sin migración; «editar» = permiso del módulo.

### Rollback
Revertir el merge de la rama `inicio-hoy`. No hay migraciones ni datos nuevos más allá de actividades «Seguimiento hecho», que son registros normales del historial.

## Tasks
<!-- generated by tasks on 2026-12-18; IDs are stable, do not renumber -->

Numeración de criterios (IDs estables; la spec retiró uno, así que AC11–AC16 son sus criterios 10.º–15.º): AC1 orden y posición · AC2 saludo sin frase · AC3 tarea ajena fuera · AC4 sin permiso de contenido · AC5 tope 5 y «Ver N más» · AC6 tarea hecha · AC7 deshacer tarea · AC8 seguimiento hecho · AC9 deshacer seguimiento · AC10 *(retirado tras analyze, F1)* · AC11 vacío · AC12 fallo parcial · AC13 teclado · AC14 cifras en un bloque · AC15 personalización conservada · AC16 sin franja de cifras vacía.

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 | [P] | Write failing tests for `buildToday` | `node --test src/lib/today.test.ts` falla por módulo inexistente; cubre orden por `dayKey` (incl. cerca de medianoche en `America/Cancun`), tope 5 + Σmore, fuentes ausentes, `canComplete`, vacío + próxima cita, `failed`, textos `when` | — | AC1 AC4 AC5 AC11 AC12 | 1 |
| T002 |  | Implement `buildToday` in `src/lib/today.ts` | `node --test src/lib/today.test.ts` verde; tsc y eslint sin errores nuevos en archivos tocados (§0) | T001 | AC1 AC4 AC5 AC11 AC12 | 1 |
| T003 |  | Implement `loadToday` in `src/lib/today-data.ts` with injectable queries and tests | `node --test src/lib/today-data.test.ts` verde: filtro de tareas con `assignedToId = userId`; sin consulta de contenido sin permiso; una consulta que lanza → fuente en `failed`; todas las consultas con `take` ≤ 6; citas `CANCELLED` excluidas; seguimientos archivados/ganados/perdidos excluidos; las cuatro consultas fallando → lanza `DbUnavailable` | T002 | AC3 AC4 AC12 | 1 |
| T004 | [P] | Implement `POST /api/deals/[id]/follow-up` (complete/undo) over pure `src/lib/follow-up-complete.ts` | `node --test src/lib/follow-up-complete.test.ts` verde: complete → `followUpAt` nulo + `ActivityLog` NOTA «Seguimiento hecho»; undo → fecha restaurada + actividad borrada; deal ajeno → 404; sin seguimiento → 409; `followUpNotifiedAt` intacto; cuerpo inválido → 400 por zod; undo con actividad ajena, de otro tipo o de hace > 10 min → 404 sin tocar la fecha; tsc/eslint sin errores nuevos | — | AC8 AC9 | 1 |
| T005 | [P] | Add `/tasks?task=<id>` deep link (resaltar y desplazar) | en el navegador, `/tasks?task=<id real>` desplaza a esa tarea y la marca; `/tasks` sin parámetro igual que antes; tsc/eslint sin errores nuevos | — | spec «What the user can do» (llegar al elemento) | 1 |
| T006 |  | Build `TodayStrip` and wire it into `DashboardCustomizer` and `app/page.tsx` | captura 1440×900 y 375×812: «Hoy» bajo el titular y la fecha, sin frase de estado, sobre cifras y widgets; marcar hecho una tarea → sale la fila, región `role="status"` anuncia, Tareas la muestra completada; Deshacer → vuelve; lo mismo con un seguimiento y su historial; con la red cortada al marcar → la fila vuelve y la región dice «No se guardó»; un título de 120 caracteres se recorta y su nombre accesible es el título completo; `npm test` verde y tsc/eslint sin errores nuevos | T002 T003 T004 | AC1 AC2 AC6 AC7 AC8 AC9 AC11 AC12 | 1 |
| T007 | [P] | Write failing tests for `splitWidgets`/`mergeWidgets` | `node --test src/lib/dashboard-layout.test.ts` falla por módulo inexistente; cubre orden relativo, ids desconocidos, sin cifras | — | AC14 AC15 AC16 | 1 |
| T008 |  | Mark KPI widgets `kind: "stat"`, add `href` to `StatStrip`, render stats as one strip in view mode | `node --test src/lib/dashboard-layout.test.ts` verde; captura 1440×900: las cifras elegidas en un bloque con divisores y en su orden; los 22 widgets de §3 marcados `kind: "stat"`; cada cifra con nombre accesible «<etiqueta>: <valor>» y etiqueta completa sin recorte; sin cifras → sin franja; tsc/eslint sin errores nuevos | T007 | AC14 AC15 AC16 | 1 |
| T009 |  | Split edit mode into Cifras / Widgets groups and save only after a user action | en el navegador: reordenar y quitar en cada grupo funciona y se guarda; al cargar Inicio no sale ningún `PATCH /api/dashboard-preferences` en la red; tras recargar el orden se conserva; sin cifras elegidas, el modo edición muestra «Aún no tienes cifras: añádelas desde el panel» | T008 T006 | AC15 | 1 |
| T010 |  | Verify keyboard path and run the closing checks | recorrido con Tab anotado (filas de «Hoy», «Marcar hecho» y «Deshacer» antes que cifras, foco visible); capturas frente al boceto en `02-DOCS/wiki/sdd/verifications/inicio-hoy-<fecha>.md`; `/impeccable critique` de Inicio con F1, F2, F3 `fixed`; `npm test` verde; `npx tsc --noEmit` ≤ 52 y `npx eslint app src auth.ts auth.config.ts middleware.ts` ≤ 572 sin errores nuevos en archivos tocados; `npm run build` sin errores | T005 T006 T009 | AC13 + todos | — |

**T002 — Interfaces**
- Produces: `buildToday(input: TodayInput) -> TodayModel` exactamente como en §3 (`rows ≤ 5`, `more[]` con `{ source, href, label, count }`, `empty`, `nextAppointment?`, `failed[]`); `TodayRow = { key, source, id, title, when, overdue, sortAt, href, canComplete }`.
- Hrefs: tarea `/tasks?task=<id>`, seguimiento `/pipeline/<dealId>`, contenido `/contenido/<clientId>`, cita `/appointments/<id>`.

**T003 — Interfaces**
- Consumes: `buildToday` (T002); `hasPermission(role, permissions, "content")` de `src/lib/permissions.ts`; zona horaria de `Organization.timezone` (por defecto `America/Cancun`).
- Produces: `loadToday({ organizationId, userId, role, permissions, now }, queries: TodayQueries = prismaTodayQueries) -> Promise<TodayModel>`, con `TodayQueries = { timeZone(org) ; tasks(...) ; followUps(...) ; content(...) ; appointments(...) ; nextAppointment(...) }`, cada una devolviendo `{ rows, total }`; sin caché: no usa `withDbFallback`.

**T004 — Interfaces**
- Produces: `POST /api/deals/[id]/follow-up` `{ action: "complete" }` → `200 { previousFollowUpAt: string|null, activityId: string }` | 401 | 403 | 404 | 409; `{ action: "undo", previousFollowUpAt, activityId }` → `200 {}` | 404. Transacción en ambos.

**T005 — Interfaces**
- Produces: `/tasks?task=<id>` → la pantalla de Tareas desplaza a la tarea con ese id y la resalta; id desconocido → se ignora. Lo consume `buildToday` (href de tarea).

**T006 — Interfaces**
- Consumes: `TodayModel` (T002) vía prop `today` desde `app/page.tsx`; `PATCH /api/tasks { id, isCompleted }` (existente); ruta de T004; `useToast().addToast(msg, type)` **sin** acción; «Deshacer» solo en la región `role="status"` de «Hoy».

**T008 — Interfaces**
- Produces: `WidgetDefinition.kind?: "stat"` y `stat?: (data: DashboardData) => StatItem`; `StatItem.href?: string`; `splitWidgets(ids: string[], map: Record<string, WidgetDefinition>) -> { stats: string[], others: string[] }`, `mergeWidgets(stats: string[], others: string[]) -> string[]`.

**T009 — Interfaces**
- Consumes: `splitWidgets`/`mergeWidgets` (T008); `PATCH /api/dashboard-preferences { widgets, tabs }` (existente).
- Produces: guardar solo desde los manejadores de añadir/quitar/reordenar, nunca desde un efecto de montaje.

## Review Workload Forecast

| Dimension | Forecast | Why |
| --- | --- | --- |
| Estimated changed lines | 700–900 | 4 módulos nuevos con tests, 1 ruta, 1 componente, cambios en 6 archivos existentes |
| Files / areas | ~14: `src/lib/today*`, `src/lib/follow-up-complete*`, `src/lib/dashboard-layout*`, `app/api/deals/[id]/follow-up`, `app/page.tsx`, `app/tasks/page.tsx`, `src/components/dashboard/*`, `src/components/ui/StatStrip.tsx`, `src/lib/dashboardWidgets.tsx` | datos, API, UI, tests |
| Risk | máximo tier 1; 0 tareas tier 2 | `rsc risk` por grupo de rutas: todas tier 1, un revisor por tarea |
| Suggested delivery | ask-on-risk | supera `line_budget` 400 y `file_budget` 12; se entrega en una rama con commits por tarea y revisión por tarea, sin partir el PR porque las piezas solo tienen sentido juntas en Inicio |
