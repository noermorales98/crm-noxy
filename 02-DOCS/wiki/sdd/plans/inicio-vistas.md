---
type: plan
title: Plan — Inicio con vistas editables
description: Cómo se construyen las vistas de Inicio (Mi día, Ventas, Contenido y las que cree cada persona) con migración aditiva tolerante, materialización perezosa, permisos del widget nuevo y selector accesible; tareas T001–T010.
tags: [sdd, plan, inicio, prisma]
timestamp: 2026-12-19T21:45:00Z
topic: sdd
slug: inicio-vistas
branch: inicio-vistas
status: draft
---

# Plan — Inicio con vistas editables

> Spec: [inicio-vistas](../specs/inicio-vistas.md) (aprobada 2026-12-19). Constitución: [constitution](../constitution.md). Plan hermano: [inicio-hoy](inicio-hoy.md).
> Revisión 4 (3.ª pasada: `isMissingSchemaError` en T001, vistas fuera de `withDbFallback`, ayudas de fecha extraídas, PATCH antiguo en T004). Revisión 3 (2026-12-19, tras la 2.ª pasada de analyze: lectura antigua con `select`, semana en medianoches UTC, ids propios, interfaces completas). Revisión 2 (2026-12-19): corrige los 23 hallazgos de `analyze` (4 altos): despliegue tolerante, catálogos inyectados, permisos del widget nuevo, ids de vistas, almacén transaccional.

## 0. Global constraints (verbatim; cada tarea las hereda)
- **Máximo de vistas por persona: 8** (`MAX_VIEWS = 8`). **Nombre de vista: 1 a 30** caracteres tras recortar espacios.
- **Claves de partida:** `mi-dia`, `ventas`, `contenido`. Rótulos: «Mi día», «Ventas», «Contenido». Id de una vista de partida aún no guardada: `preset:<clave>`. Punto de partida «vacía»: `from: "empty"` = `widgets: []`, `tabs: []` (solo «Hoy», que no se guarda).
- **Clave de comparación:** `nameKey = quitarAcentos(nombre.trim()).toLowerCase()` (NFD sin marcas combinadas), columna `VarChar(90)` (el NFD de 30 jamos Hangul llega a 90). «Mi día» y «mi dia» son el mismo nombre.
- **Semana de «Publicaciones de la semana»:** lunes a domingo según la zona de la organización (`notifyTimeZone(await organizationTimeZone(orgId))`). `ContentItem.date` se guarda como **medianoche UTC del día** (`prisma/schema.prisma`, mismo criterio que `contentUpcoming` con `utcDayFromKey(zonedDateKey(…))`), así que los límites son medianoches UTC: `gte` lunes y `lt` lunes siguiente. Tope de filas leídas: `take: 100`.
- **Ids de los diseños de partida** (existen en `WIDGET_MAP`, salvo `week_content`, que crea T003):
  - Mi día: cifras `tasks_pending`, `appointments_upcoming`, `followups_overdue`; listas `google_calendar_events`, `followups_overdue_list`.
  - Ventas: cifras `pipeline_value`, `closing_rate`, `revenue_month`, `payments_pending`; listas `deals_by_stage`, `followups_overdue_list`, `recent_payments_widget`.
  - Contenido: cifras `campaigns_active`, `projects_active`, `client_payments_pending`; listas `week_content`, `latest_campaigns_widget`, `recent_projects_widget`.
  - Pestañas de las tres: `DEFAULT_TABS`.
- **Rutas** bajo `app/api/dashboard-views/`, dentro del módulo de permisos `crm` (se añade `/api/dashboard-views` a `API_MODULE_PREFIXES`, T010). Todo input externo con zod (regla 20); errores con `jsonFromUnknownError` (regla 12); `Cache-Control: no-store`.
- **Listas con límite** (regla 23): vistas `take: MAX_VIEWS`; contenido `take: 100`.
- **Seguridad de id (reglas 11 y 20):** toda escritura sobre una vista filtra por `{ id, userId, organizationId }` de la sesión; un id ajeno devuelve 404.
- Texto visible en español. Controles con teclado y foco; 375 px sin scroll horizontal de página (reglas 21 y 22).
- Tests con `node --test` (imports con extensión `.ts` en `src/lib`); la lógica nueva en `src/lib/` lleva su `*.test.ts` (regla 6). Los módulos `.tsx` de widgets y pestañas **no** se importan desde los tests: se inyectan o se comprueban leyendo el fuente.
- Línea base: eslint ≤ 621 errores, `tsc` sin errores nuevos en archivos tocados, `npm run build` en verde (reglas 7–9). Commits con gitmoji + Conventional Commits en español (regla 14).
- **Orden de despliegue y tolerancia (regla 15):** el SQL de la migración se aplica **antes** de que el código llegue a producción. Aun así el código tolera su ausencia: (a) toda lectura y escritura **antigua** de `DashboardPreference` (`app/page.tsx`, `GET`/`PATCH /api/dashboard-preferences`) lleva `select: { widgets: true, tabs: true }` explícito, para no pedir `activeViewId`; (b) `activeViewId` y las vistas se leen en consultas aparte, con su propio `try/catch`; (c) un error de tabla o columna inexistente (`P2021`, `P2022`, reconocido por `isMissingSchemaError` en `src/lib/db-errors.ts`, con su test) se trata como «lectura de vistas caída» (AC11) y no rompe Inicio ni el guardado antiguo.
- **La migración no se aplica a producción desde este trabajo.** Se entrega como `schema.prisma` + `prisma/add_dashboard_views.sql` + `prisma/rollback_dashboard_views.sql`; la dueña la aplica. En local, solo contra una base cuyo host sea `localhost`/`127.0.0.1` (se comprueba sin imprimir credenciales).
- Nada se sube a GitHub (`main` despliega en Vercel): commits locales.
- **Rama `inicio-vistas`:** excepción a «directo a `main`» (regla 15) porque el cambio es tier 2 y exige aprobación humana para fusionar; queda registrada en `decisions.md` el 2026-12-19, antes de implementar (T009 solo la repasa).

## 1. Contexto y restricciones
- Hoy hay **un** diseño por persona y organización: `DashboardPreference` con `widgets Json`, `tabs Json` (ambos obligatorios) y `@@unique([userId, organizationId])`. `app/page.tsx` lo lee, filtra con `WIDGET_MAP`/`TAB_MAP` y cae a `DEFAULT_WIDGETS`/`DEFAULT_TABS`. `DashboardCustomizer` guarda con `PATCH /api/dashboard-preferences` tras 500 ms de espera, nunca al montar, y con `keepalive` al salir. Otro cliente del mismo `PATCH` es `EditorialWorkspace.tsx`.
- `fetchDashboardData(keys, orgId, now)` y `DATA_FETCHERS` no conocen rol ni permisos; `/api/dashboard-data` solo exige `crm` y admite hasta 12 claves por petición.
- La caché de reserva `withDbFallback` de `app/page.tsx` es **por organización** (clave `dashboard-data:<org>:<keys>`).
- La spec exige no perder ningún diseño actual (AC1), migración aditiva y reversible, y que «Hoy» no cambie.

## 2. Arquitectura
```text
app/page.tsx ──(findMany views + findUnique pref, en paralelo, withDbFallback)──► resolveViews() ──► DashboardCustomizer
                                                                                                    ├─ DashboardViewSwitcher / NewViewDialog
DashboardCustomizer ── guardar diseño ─► PATCH  /api/dashboard-views/:id   ┐
                    ── cambiar de vista ► PUT    /api/dashboard-views/active├► dashboard-views-service ─► ViewStore ─► Prisma
                    ── crear/renombrar/borrar/restaurar ► POST/PATCH/DELETE┘
                    ── datos de la vista nueva ─► GET /api/dashboard-data?keys= (en tandas de ≤ 12, con permiso de Contenido)
```
Componentes:
- **`src/lib/dashboard-views.ts`** (puro, sin Prisma ni `.tsx`): tipos, diseños de partida con ids literales, validación de nombres, tope, `resolveViews` y `pickActiveView`, que reciben los catálogos inyectados.
- **`src/lib/dashboard-views-service.ts`**: reglas de negocio sobre un `ViewStore` inyectable (transacción, conteo, lectura del diseño antiguo); `src/lib/dashboard-views-store.ts` lo implementa con Prisma.
- **`src/lib/week-content.ts`** (puro): `weekRange`, `groupByClient`, `gateByPermission`. El fetcher de `dashboardData.ts` los usa.
- **Rutas** `app/api/dashboard-views/**`: auth, zod y llamada al servicio. Sin ruta `GET` de lista: la página lee directo.
- **`DashboardViewSwitcher.tsx` + `NewViewDialog.tsx`**: sin red; reciben callbacks.

**Decisión central: materialización perezosa.** Mientras una persona no haga nada, no se escribe nada: las tres vistas de partida son *virtuales* (`preset:*`), con «Mi día» construida desde su `DashboardPreference` antiguo si existe (o el diseño de partida de «Mi día» si no). La primera acción que muta (editar, cambiar de vista, crear, renombrar, borrar, restaurar) llama a `ensureViews`, que guarda las tres filas y aplica la acción en la misma transacción. `ensureViews` es idempotente: si dos peticiones compiten y una falla por el índice único (`P2002`), relee y sigue. Por qué: no se reescribe nada al abrir Inicio, no hay script de datos sobre producción y quien nunca personaliza no gasta filas. Alternativa descartada: copiar todos los diseños en la migración (no reversible limpiamente).

**«Diseño por defecto» (AC11).** Si la lectura de **vistas** falla (incluye `P2021`/`P2022`), Inicio usa el diseño antiguo (el de `DashboardPreference` si se pudo leer, si no `DEFAULT_WIDGETS`/`DEFAULT_TABS`, como hoy), oculta el selector y no ofrece crear ni cambiar de vista.

**Permisos y caché del widget nuevo (H3, H4).** `fetchDashboardData` recibe un cuarto argumento y cada fetcher de `DATA_FETCHERS` un tercero (`(orgId, now, access)`): `access: { content: boolean }`, por defecto `{ content: false }`. `app/page.tsx` y `/api/dashboard-data` lo calculan con `hasPermission(role, permissions, "content")`. La clave de la caché compartida de `app/page.tsx` añade el permiso (`…:c0` / `…:c1`), así que nunca se sirve a alguien sin permiso lo guardado para alguien con él. `/api/dashboard-data?keys=weekContent` devuelve vacío sin permiso.

## 3. Interfaces y contratos
```ts
// src/lib/dashboard-views.ts
export const MAX_VIEWS = 8;
export type PresetKey = "mi-dia" | "ventas" | "contenido";
export type StartFrom = PresetKey | "empty";
export type Catalog = { widgetIds: ReadonlySet<string>; tabIds: ReadonlySet<string>; defaultWidgets: readonly string[]; defaultTabs: readonly string[] };
export type DashboardViewDTO = { id: string; name: string; preset: PresetKey | null; widgets: string[]; tabs: string[]; position: number };
export type ViewRow = { id: string; name: string; preset: string | null; widgets: unknown; tabs: unknown; position: number };
export function startingLayout(from: StartFrom, tabs: readonly string[]): { widgets: string[]; tabs: string[] };  // "empty" => [] y []
export function presetName(key: PresetKey): string;
export function normalizeName(raw: string): string;                       // recorta espacios
export function nameKey(raw: string): string;                             // ver §0
export type NameError = "empty" | "too-long" | "duplicate";
export function validateViewName(raw: string, existing: { id: string; name: string }[], selfId?: string): { ok: true; name: string } | { ok: false; reason: NameError };
export function nameErrorMessage(reason: NameError): string;              // español: «Escribe un nombre», «Máximo 30 caracteres», «Ya tienes una vista con ese nombre»
export function canCreateView(count: number): boolean;                    // count < MAX_VIEWS
export function canDeleteView(count: number): boolean;                    // count > 1
export function resolveViews(rows: ViewRow[], legacy: { widgets: unknown; tabs: unknown } | null, catalog: Catalog): DashboardViewDTO[];
export function pickActiveView(views: DashboardViewDTO[], activeId: string | null | undefined): DashboardViewDTO;
export function nextActiveAfterDelete(views: DashboardViewDTO[], deletedId: string): string;   // la anterior; si era la primera, la siguiente
```
```ts
// src/lib/dashboard-views-service.ts
export interface ViewStore {
  transaction<T>(fn: (tx: ViewStore) => Promise<T>): Promise<T>;
  list(userId: string, orgId: string): Promise<ViewRow[]>;            // take MAX_VIEWS, orden position, createdAt
  legacy(userId: string, orgId: string): Promise<{ widgets: unknown; tabs: unknown; activeViewId: string | null } | null>;
  insertMany(userId: string, orgId: string, rows: NewRow[]): Promise<void>;   // P2002 => lanza ViewConflict
  update(userId: string, orgId: string, id: string, patch: Partial<{ name: string; nameKey: string; widgets: string[]; tabs: string[] }>): Promise<number>;   // where { id, userId, organizationId }; 0 filas => not-found
  remove(userId: string, orgId: string, id: string): Promise<number>;
  setActive(userId: string, orgId: string, id: string, fallback: { widgets: string[]; tabs: string[] }): Promise<void>;  // upsert; sin fila usa fallback
}
// ctx = { userId: string; orgId: string; catalog: Catalog }; NewRow = { name; nameKey; preset: PresetKey | null; widgets: string[]; tabs: string[]; position: number }
export async function ensureViews(store: ViewStore, ctx: Ctx): Promise<ViewResult>;   // idempotente; relee ante P2002
export async function createView(store, ctx, input: { name: string; from: StartFrom }): Promise<ViewResult>;
export async function renameView(store, ctx, id: string, name: string): Promise<ViewResult>;
export async function deleteView(store, ctx, id: string): Promise<ViewResult>;
export async function restoreView(store, ctx, id: string): Promise<ViewResult>;     // solo vistas con preset
export async function saveLayout(store, ctx, id: string, layout: { widgets: string[]; tabs: string[] }): Promise<ViewResult>;
export async function setActiveView(store, ctx, id: string): Promise<ViewResult>;
// ViewResult y ViewError viven en src/lib/dashboard-views.ts (T001) para que el cliente (T006) no dependa de T004:
// export type ViewResult = { views: DashboardViewDTO[]; activeId: string };
// export class ViewError extends Error { code: "name" | "limit" | "last" | "not-found" | "not-restorable"; }
```
Todas aceptan `id` real o `preset:<clave>`; todas devuelven la lista con **ids reales** y el `activeId`, y el cliente sustituye lo que tenía. La vista recreada con el nombre de una de partida (AC14) es una vista normal: `preset: null`, sin «Restaurar».

Rutas (401 sin sesión, 400 cuerpo inválido, 409 nombre repetido, 422 tope o última vista, 404 inexistente, 503 si la tabla no existe):
- `POST /api/dashboard-views` `{ name, from }` → `201 ViewResult`.
- `PATCH /api/dashboard-views/:id` `{ name? | widgets,tabs? | restore?: true }` → `ViewResult`.
- `DELETE /api/dashboard-views/:id` → `ViewResult` (la activa pasa a `nextActiveAfterDelete`).
- `PUT /api/dashboard-views/active` `{ id }` → `ViewResult`.
- `PATCH /api/dashboard-preferences` (existe) se mantiene para páginas abiertas con el código viejo y para `EditorialWorkspace`: escribe en la vista activa si ya está guardada y en el diseño antiguo si no.

Widget nuevo: `week_content` (rótulo «Publicaciones de la semana», lista, `dataKeys: ["weekContent"]`); `weekContent` = `{ weekContent: { clients: { clientId, name, items: { id, title, date, publishStatus }[] }[] } }`, vacío sin `access.content`; cada fila enlaza a `/contenido/<clientId>`.
```ts
// src/lib/week-content.ts
export function weekRange(now: Date, timeZone: string): { start: Date; end: Date };      // calcula la clave de fecha de hoy en la zona, retrocede al lunes y devuelve medianoches UTC: start = lunes, end = lunes + 7 (excluido)
export function groupByClient<T extends { clientId: string; clientName: string }>(items: T[]): { clientId: string; name: string; items: T[] }[];
export function gateByPermission<T>(canSee: boolean, value: T, empty: T): T;
```

## 4. Modelo de datos y flujo
```prisma
model DashboardView {
  id             String   @id @default(cuid())
  userId         String
  organizationId String
  name           String   @db.VarChar(30)
  nameKey        String   @db.VarChar(90)
  preset         String?  @db.VarChar(16)      // 'mi-dia' | 'ventas' | 'contenido' | null
  widgets        Json
  tabs           Json
  position       Int      @default(0)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  @@unique([userId, organizationId, nameKey])
  @@index([userId, organizationId, position])
}
// User: + dashboardViews DashboardView[]   ·   Organization: + dashboardViews DashboardView[]
// DashboardPreference: + activeViewId String?   (sin relación: si la vista no existe, se usa la primera)
```
- **Aditiva y reversible:** `add_dashboard_views.sql` = `CREATE TABLE` + `ALTER TABLE … ADD COLUMN activeViewId NULL`; `rollback_dashboard_views.sql` = `DROP TABLE DashboardView` + `ALTER TABLE … DROP COLUMN activeViewId`. El diseño antiguo nunca se toca.
- **Cliente de Prisma:** al cambiar el esquema se sube `PRISMA_CLIENT_KEY` en `src/lib/db.ts` (`prisma_v16` → `prisma_v17`).
- **Lectura (`app/page.tsx`):** `findMany` de vistas (`take: MAX_VIEWS`) y `findUnique` de la preferencia en paralelo. La lectura de la preferencia antigua va en `withDbFallback`, como hoy. La de vistas va **fuera** de `withDbFallback`, en un `try/catch` propio: `isMissingSchemaError(error)` (o `isDbUnavailableError`) → `views = null` (lectura caída), cualquier otro error se relanza; cero filas → `views = []` (vistas virtuales). `withDbFallback` relanza P2021/P2022, por eso no puede envolver las vistas. Un error de esquema ausente cuenta como lectura caída solo para las vistas: la lectura antigua de la preferencia usa `select` explícito y sigue funcionando.
- **Tope bajo concurrencia:** crear cuenta las filas dentro de la transacción y devuelve `limit` (422) si ya hay 8. El índice único protege los nombres; `P2002` se mapea a 409.
- **Cambio de vista en el cliente:** el servidor manda los diseños de todas las vistas y los datos solo de la activa. Al cambiar, el cliente pide con `/api/dashboard-data` las claves que aún no tiene, **en tandas de hasta 12**, y registra la vista activa con `PUT …/active` usando la misma espera de 500 ms y el mismo vaciado con `keepalive` al salir que el guardado de diseño. Sin fila de preferencia, `setActive` la crea con `DEFAULT_WIDGETS` y `DEFAULT_TABS` (las columnas son obligatorias).
- **Borrar:** la vista activa borrada pasa a `nextActiveAfterDelete` (la anterior; si era la primera, la siguiente).
- **Reintento de guardado:** igual que hoy («No se guardó tu cambio» con «Reintentar»), ahora contra la vista activa.

## 5. Estrategia de pruebas (por criterio de aceptación)
| AC | Qué prueba | Nivel | Qué se simula |
|---|---|---|---|
| AC1 | `resolveViews` con diseño antiguo → «Mi día» = antiguo; **`ensureViews` con almacén en memoria copia el antiguo a «Mi día» sin pérdida** | unidad (`dashboard-views.test.ts`, `dashboard-views-service.test.ts`) | Prisma |
| AC2 | `resolveViews` sin diseño antiguo → las tres de partida con los ids de §0 | unidad | nada |
| AC3 | `saveLayout` cambia solo la vista pedida | unidad del servicio | Prisma |
| AC4 | `pickActiveView` con id válido, inválido y nulo; `setActiveView` guarda y, sin fila de preferencia, la crea con valores por defecto | unidad del servicio | Prisma |
| AC5 | `canDeleteView`; `deleteView` de la última → `ViewError("last")`; la interfaz no ofrece «Borrar» con una sola vista | unidad + contrato del componente | Prisma |
| AC6 | `canCreateView`; `createView` con 8 → `ViewError("limit")` y mensaje con el máximo | unidad + contrato | Prisma |
| AC7 | crear desde «Ventas» copia sin compartir arrays; `from: "empty"` → `[]` y `[]` | unidad | Prisma |
| AC8, AC12, AC13 | `validateViewName`: vacío, espacios, 31 caracteres, «ventas» vs «Ventas», « Ventas », «Mi dia» vs «Mi día»; `nameErrorMessage` en español | unidad | nada |
| AC9 | `restoreView` devuelve la de partida a su diseño y no toca otras; `ViewError("not-restorable")` en una propia | unidad | Prisma |
| AC14 | tras borrar una de partida, crear con su nombre funciona y queda con `preset: null` | unidad | Prisma |
| AC10 | `weekRange` (lunes–domingo, cambio de zona, domingo por la noche); `groupByClient`; `take: 100` en el fetcher (contrato de código) | unidad + contrato | nada |
| AC15 | `gateByPermission(false, …)` devuelve vacío; contrato: `page.tsx` y `/api/dashboard-data` pasan `access`, y la clave de caché lleva `:c0`/`:c1` | unidad + contrato de código | nada |
| AC11 | contrato de `app/page.tsx`: lectura de vistas dentro de `withDbFallback`, `P2021`/`P2022` como lectura caída, selector oculto | contrato de código + prueba de `isMissingSchemaError` | nada |
| AC16 | contrato del componente (`min-h-11`, `overflow-x-auto`, nombre sin partir) + medición en el navegador a 375 px | contrato + navegador | — |
| Spec «Behaviour» | borrar la activa → `nextActiveAfterDelete`; reintento de guardado | unidad + contrato | Prisma |
| Todos | migración probada en una base local con diseños guardados: antes/después igual en «Mi día»; los ids de los diseños de partida existen en `WIDGET_MAP` (contrato de fuente) | integración local + contrato | — |

## 6. Secuencia y dependencias
T001, T002, T003 y T010 son independientes entre sí (archivos distintos). T004 necesita T001, T002 y T010. T005 necesita T004 y T003. T006 necesita T001. T007 necesita T005 y T006. T008 necesita T007 y T003. T009 cierra.

## 7. Riesgos y decisiones abiertas (ordenados)
1. **Datos de producción y orden de despliegue.** Si el código llega antes que el SQL, la lectura falla. *Mitigación:* el SQL va antes (§0); el código trata `P2021`/`P2022` como lectura caída (Inicio sigue con el diseño antiguo); migración solo aditiva; prueba en la copia local; revisión de tres refutadores.
2. **Fuga de contenido entre personas.** Datos de contenido en la caché por organización. *Mitigación:* el permiso va en la clave de la caché y `weekContent` se vacía sin permiso.
3. **Carrera al crear la octava vista o al materializar.** *Mitigación:* conteo dentro de transacción; `ensureViews` idempotente con relectura ante `P2002`.
4. **Clientes viejos del `PATCH` de preferencias** (página abierta, `EditorialWorkspace`). *Mitigación:* la ruta se mantiene y escribe en la vista activa si ya existe.
5. **Peso de Inicio.** Una consulta más por carga. *Mitigación:* en paralelo con la preferencia, con `take: 8`; se mide antes y después en el servidor de desarrollo.
6. **Selector en móvil.** Otro control arriba. *Mitigación:* fila con desplazamiento interno de 44 px; se mide en el navegador (T008).
7. **Acentos y MySQL.** El índice único puede tratar «día» y «dia» igual. *Mitigación:* `nameKey` ya quita acentos, así que la aplicación y la base coinciden; se anota en la spec como precisión.
8. **Decisión para `implement`:** menú desplegable o diálogo para renombrar, restaurar y borrar; no cambia el contrato.

## Tasks
<!-- generated by tasks on 2026-12-19, revisada tras analyze; IDs are stable, do not renumber -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
|---|---|---|---|---|---|---|
| T001 | [P] | `src/lib/dashboard-views.ts`: tipos, diseños de partida con ids literales, nombres (`nameKey` con acentos), tope, `resolveViews`/`pickActiveView`/`nextActiveAfterDelete` con catálogo inyectado; y `isMissingSchemaError` (P2021/P2022) en `src/lib/db-errors.ts` con `src/lib/db-errors.test.ts` | `node --test src/lib/dashboard-views.test.ts` verde (primero rojo por aserción con stub) | — | AC1, AC2, AC4, AC5, AC6, AC7, AC8, AC12, AC13 | 1 |
| T002 | [P] | `schema.prisma` (`DashboardView`, relaciones en `User` y `Organization`, `activeViewId`), `prisma/add_dashboard_views.sql`, `prisma/rollback_dashboard_views.sql` y `PRISMA_CLIENT_KEY` v17 | `npx prisma validate` y `prisma generate` sin errores; SQL y marcha atrás aplicados en la copia local (host local comprobado) con `DESCRIBE` antes/después | — | AC1–AC9 | 2 |
| T003 | [P] | `src/lib/week-content.ts` (`weekRange`, `groupByClient`, `gateByPermission`, y las ayudas de fecha `zonedDateKey`, `utcDayFromKey`, `shiftDateKey` movidas desde `dashboardData.ts`, que las importa; sin Prisma), widget `week_content`, fetcher `weekContent` con `take: 100`, argumento `access` en `fetchDashboardData`/`DATA_FETCHERS`, y su paso desde `app/page.tsx` y `app/api/dashboard-data/route.ts` (incluida la clave de caché `:c0`/`:c1`) | `node --test src/lib/week-content.test.ts src/lib/dashboard-data-contract.test.ts` verdes (prueba de equivalencia: `weekRange` y la ventana de `contentUpcoming` dan las mismas fechas; la prueba de `weekRange` usa fechas guardadas como medianoche UTC y zonas UTC−5 y UTC+9); `WIDGET_MAP.week_content.label` = «Publicaciones de la semana» | — | AC10, AC15 | 2 |
| T004 | | `dashboard-views-service.ts`, `dashboard-views-store.ts`, rutas `app/api/dashboard-views/**`, mapeo `P2002` → 409 y `isMissingSchemaError` → 503, y ajuste de `PATCH`/`GET /api/dashboard-preferences` (`select: { widgets, tabs }` también en el `upsert`; escribe en la vista activa si existe, con su propio `try/catch` para `activeViewId`) | `node --test src/lib/dashboard-views-service.test.ts` verde (incluye `ensureViews` copiando el diseño antiguo, concurrencia simulada y borrar la activa); contrato de rutas: zod, auth, `take`, códigos; **prueba negativa:** un id de otra persona u organización da `not-found` y no se modifica; el `PATCH` antiguo sigue funcionando con un almacén que lanza P2022 | T001, T002, T010 | AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC12, AC13, AC14 | 2 |
| T005 | | `app/page.tsx` y props de `DashboardCustomizer`: leer vistas con `store.list` fuera de `withDbFallback` (§4), `select` explícito en la lectura antigua, `access` y selector oculto en error | contrato `inicio-vistas-contract.test.ts` (lectura en `withDbFallback`, `select` explícito en la preferencia antigua, permiso en la clave) verde; una prueba de comportamiento: con un almacén que lanza P2022, la lectura de vistas da `views === null` sin lanzar; `npx tsc --noEmit` sin errores nuevos | T004, T003 | AC1, AC2, AC4, AC11, AC15 | 2 |
| T006 | | `DashboardViewSwitcher` y `NewViewDialog` con los mensajes de `nameErrorMessage` | contrato del componente verde (`min-h-11`, `overflow-x-auto`, teclado, `role="status"`, sin «Borrar» con una sola vista, mensaje del tope); sin `any` nuevos | T001 | AC5, AC6, AC7, AC8, AC9, AC12, AC13, AC14, AC16 | 1 |
| T007 | | Conectar `DashboardCustomizer`: guardar en la vista activa con `keepalive` al salir, cambiar de vista pidiendo datos en tandas de ≤ 12, recordar la última, reintento de guardado | contrato de guardado por vista y de la tanda de 12 + `npm test` verde; en el navegador, cambiar de vista conserva las otras (AC3) | T005, T006 | AC3, AC4, AC7 | 1 |
| T008 | | Verificación en navegador y contra la copia local: capturas 1440×900 y 375×812, teclado, antes/después de la migración, ids de partida contra `WIDGET_MAP`, peso de la página | capturas y salida en `02-DOCS/wiki/sdd/verifications/inicio-vistas-<fecha>.md`; AC1, AC10, AC11 y AC16 comprobados con datos reales | T007, T003 | AC1, AC10, AC11, AC16 | 1 |
| T009 | | Cierre: `rsc risk`, revisión final, `02-DOCS/wiki/sdd/decisions.md` (donde ya viven las decisiones de las features SDD) y, si hay una de proceso para todo el proyecto, enlazada desde `02-DOCS/wiki/harness/decisions.md` (regla 24); anotar la precisión de acentos y lo que cambie al implementar, wiki y `/impeccable critique` | `npm test`, `npx tsc --noEmit`, `npx eslint …` (≤ 621), `npm run build` verdes; `review` de la rama completa | T008 | todos | — |
| T010 | [P] | Añadir `/api/dashboard-views` → `crm` a `API_MODULE_PREFIXES` en `src/lib/permissions.ts` con su caso en `permissions.test.ts` (regla 19: pide revisión humana) | `node --test src/lib/permissions.test.ts` verde con el caso nuevo | — | acceso a la API (regla 19), no es un AC | 2 |

**T001 — Interfaces**
- Consumes: `Catalog` inyectado (`widgetIds`, `tabIds`, `defaultWidgets`, `defaultTabs`); `ViewRow`. No importa `dashboardWidgets.tsx` ni `dashboardTabs.tsx`.
- Produces: las firmas de §3, más `ViewResult`, `ViewError`, `Ctx`, `NewRow` e `isMissingSchemaError(error: unknown): boolean` (T004 y T005 la consumen). `resolveViews` filtra ids que no estén en el catálogo; sin filas devuelve las tres vistas virtuales (`preset:<clave>`) con los ids de §0, y «Mi día» usa el diseño antiguo si `legacy` es un arreglo (un `[]` guardado se respeta, como hoy en `app/page.tsx`); se descartan solo los ids que ya no estén en el catálogo; si `legacy` es `null` o no es arreglo, usa el diseño de partida.

**T003 — Interfaces**
- Consumes: `organizationTimeZone`, `notifyTimeZone`, `prisma.contentItem` (`date`, `clientId`, `publishStatus`) y `ContentClient.name`.
- Produces: `DATA_FETCHERS[key](orgId, now, access)` y `fetchDashboardData(keys, orgId, now, access?: { content: boolean })`; el formato de `weekContent` de §3.

**T004 — Interfaces**
- Consumes: T001 (`validateViewName`, `canCreateView`, `canDeleteView`, `startingLayout`, `resolveViews`), modelos de T002, `prisma` de `src/lib/db.ts`.
- Produces: `ViewStore`, las funciones de §3 y las rutas de §3; códigos HTTP de §3.

**T005 — Interfaces**
- Consumes: T004 (`ViewStore` de Prisma, `list`) y T003 (`access`); la página usa `store.list`, no `prisma` directo.
- Produces: `DashboardCustomizer` con props `views: DashboardViewDTO[] | null`, `activeId: string`; `views === null` significa lectura caída (selector oculto).

**T006 — Interfaces**
- Consumes: `DashboardViewDTO`, `MAX_VIEWS`, `canCreateView`, `canDeleteView`, `validateViewName`, `nameErrorMessage`, `startingLayout`, `ViewResult` de T001; `useDialog`, `buttonClass`, `iconButtonClass` de `src/components/ui`.
- Produces: `<DashboardViewSwitcher views activeId onSelect onCreate onRename onRestore onDelete />` y `<NewViewDialog open views onClose onSubmit />`. Los callbacks devuelven `Promise<ViewResult | { error: string }>`; el componente muestra el error en español y no cierra el diálogo.

## Review Workload Forecast

| Dimension | Forecast | Why |
|---|---|---|
| Estimated changed lines | 1100–1500 | esquema, dos SQL, servicio, almacén, 4 rutas, selector y diálogo, widget y módulo de semana, tests |
| Files / areas | ~28: `prisma/`, `src/lib/`, `app/api/dashboard-views/`, `app/page.tsx`, `src/components/dashboard/`, `permissions.ts`, tests, wiki | esquema + API + permisos + UI |
| Risk | máx. tier 2: T002, T003, T004, T005, T010 (esquema, datos, gating y permisos); T006–T008 tier 1 | tres refutadores en cada tarea tier 2; fusión con aprobación humana |
| Suggested delivery | `autochain` en la rama `inicio-vistas`, 3 tandas: (1) T001, T002, T003, T010; (2) T004, T005; (3) T006–T009 | supera el presupuesto de 400 líneas y toca esquema y permisos; cada tanda se revisa por separado |
