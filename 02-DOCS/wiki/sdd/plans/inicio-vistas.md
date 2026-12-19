---
type: plan
title: Plan — Inicio con vistas editables
description: Cómo se construyen las vistas de Inicio (Mi día, Ventas, Contenido y las que cree cada persona) con migración aditiva, materialización perezosa y selector accesible; tareas T001–T009.
tags: [sdd, plan, inicio, prisma]
timestamp: 2026-12-19T21:10:00Z
topic: sdd
slug: inicio-vistas
branch: inicio-vistas
status: draft
---

# Plan — Inicio con vistas editables

> Spec: [inicio-vistas](../specs/inicio-vistas.md) (aprobada 2026-12-19). Constitución: [constitution](../constitution.md). Plan hermano: [inicio-hoy](inicio-hoy.md).

## 0. Global constraints (verbatim; cada tarea las hereda)
- Máximo de vistas por persona: **8** (`MAX_VIEWS = 8`). Nombre de vista: **1 a 30** caracteres tras recortar espacios.
- Claves de las vistas de partida: `mi-dia`, `ventas`, `contenido`. Rótulos: «Mi día», «Ventas», «Contenido».
- Id de una vista de partida aún no guardada: `preset:<clave>` (por ejemplo `preset:mi-dia`).
- Comparación de nombres: sin mayúsculas ni espacios de los extremos (`nameKey = name.trim().toLowerCase()`).
- Semana de «Publicaciones de la semana»: lunes a domingo, en la zona de la organización (`notifyTimeZone(organizationTimeZone)`).
- Rutas nuevas bajo `app/api/dashboard-views/`; todo input externo con zod (regla 20); autenticadas (regla 11); errores con `jsonFromUnknownError` (regla 12).
- Toda lista con límite: `take: MAX_VIEWS` (regla 23). Texto visible en español. Controles con teclado y foco; 375 px sin scroll horizontal de página (reglas 21 y 22).
- Tests con `node --test`, imports con extensión `.ts` en `src/lib`; la lógica nueva en `src/lib/` lleva su `*.test.ts` (regla 6).
- Línea base: eslint 621 errores, tsc sin errores nuevos en archivos tocados, `npm run build` en verde (reglas 7–9).
- **La migración no se aplica a la base de producción desde este trabajo.** Se entrega como `schema.prisma` + `prisma/add_dashboard_views.sql`; la dueña la aplica. En local, solo contra una base cuyo host sea `localhost`/`127.0.0.1` (se comprueba sin imprimir credenciales).
- Nada se sube a GitHub (`main` despliega en Vercel): commits locales.

## 1. Contexto y restricciones
- Hoy hay **un** diseño por persona y organización: `DashboardPreference` con `widgets Json`, `tabs Json` y `@@unique([userId, organizationId])` (`prisma/schema.prisma:31`). `app/page.tsx` lo lee, filtra con `WIDGET_MAP`/`TAB_MAP` y cae a `DEFAULT_WIDGETS`/`DEFAULT_TABS`. `DashboardCustomizer` guarda con `PATCH /api/dashboard-preferences` tras 500 ms de espera y nunca al montar (spec «abrir Inicio no reescribe la preferencia»).
- La spec exige no perder ningún diseño actual (AC1), migración aditiva y reversible, y que «Hoy» no cambie.
- `fetchDashboardData(keys, orgId, now)` carga datos por clave; `/api/dashboard-data?keys=` ya sirve claves sueltas (lo usa el selector de widgets). Se reutiliza para cambiar de vista.

## 2. Arquitectura
```text
app/page.tsx ──(1 findMany views + 1 findUnique pref)──► resolveViews() ──► DashboardCustomizer
                                                                           ├─ DashboardViewSwitcher (selector, menú, «Nueva vista»)
DashboardCustomizer ── save layout ─► PATCH /api/dashboard-views/:id  ┐
                    ── switch ──────► PUT   /api/dashboard-views/active├─► dashboard-views-service ─► Prisma
                    ── create/rename/delete/restore ─► POST/PATCH/DELETE ┘
                    ── datos de la vista nueva ─► GET /api/dashboard-data?keys= (ya existe)
```
Componentes:
- **`src/lib/dashboard-views.ts`** (puro, sin Prisma): tipos, diseños de partida, validación de nombres, tope, `resolveViews`, `pickActiveView`. Es lo que se prueba a fondo.
- **`src/lib/dashboard-views-service.ts`**: lectura y escrituras con Prisma (`ensureViews`, `createView`, `renameView`, `deleteView`, `restoreView`, `saveLayout`, `setActive`), con el almacén inyectable para probarlo sin base.
- **Rutas** `app/api/dashboard-views/**`: capa fina: auth, zod, llamada al servicio.
- **`DashboardViewSwitcher.tsx` + `NewViewDialog.tsx`**: selector con desplazamiento interno, menú de la vista activa y diálogo de creación.
- **Widget `week_content`** + fetcher `weekContent` + `weekRange()` en `src/lib/`.

**Decisión central: materialización perezosa.** Mientras una persona no haga nada, no se escribe nada: las tres vistas de partida son *virtuales* (`preset:*`), con «Mi día» construida desde su `DashboardPreference` antiguo (o los valores por defecto). La primera acción que muta (editar, cambiar de vista, crear, renombrar, borrar, restaurar) llama a `ensureViews`, que guarda las tres filas y aplica la acción en la misma transacción. Por qué: (a) cumple «abrir Inicio no reescribe nada», (b) no hace falta una migración de datos sobre producción: solo cambia el esquema (tabla nueva y una columna), (c) quien nunca personaliza no gasta filas. Alternativa descartada: copiar todos los diseños en la migración (script de datos sobre producción, no reversible limpiamente).

## 3. Interfaces y contratos
```ts
// src/lib/dashboard-views.ts
export const MAX_VIEWS = 8;
export type PresetKey = "mi-dia" | "ventas" | "contenido";
export type DashboardViewDTO = { id: string; name: string; preset: PresetKey | null; widgets: string[]; tabs: string[]; position: number };
export function presetLayout(key: PresetKey): { name: string; widgets: string[]; tabs: string[] };
export function normalizeName(raw: string): string;            // recorta espacios
export function nameKey(raw: string): string;                  // normalizeName(raw).toLowerCase()
export function validateViewName(raw: string, existing: { id: string; name: string }[], selfId?: string):
  { ok: true; name: string } | { ok: false; reason: "empty" | "too-long" | "duplicate" };
export function canCreateView(count: number): boolean;         // count < MAX_VIEWS
export function canDeleteView(count: number): boolean;         // count > 1
export function resolveViews(rows: ViewRow[], legacy: { widgets?: string[]; tabs?: string[] } | null): DashboardViewDTO[];
export function pickActiveView(views: DashboardViewDTO[], activeId: string | null | undefined): DashboardViewDTO;
```
Rutas (todas `Cache-Control: no-store`, 401 sin sesión, 400 con cuerpo inválido, 409 por nombre repetido, 422 por tope o por borrar la última):
- `GET /api/dashboard-views` → `{ views: DashboardViewDTO[], activeId: string }`.
- `POST /api/dashboard-views` `{ name, from: PresetKey | "empty" }` → `201 { view }`.
- `PATCH /api/dashboard-views/:id` `{ name? , widgets? , tabs? , restore?: true }` → `{ view }` (`:id` puede ser `preset:<clave>`).
- `DELETE /api/dashboard-views/:id` → `{ activeId }`.
- `PUT /api/dashboard-views/active` `{ id }` → `{ activeId }`.
- `PATCH /api/dashboard-preferences` (existe) se mantiene para clientes con la página vieja abierta: escribe en la vista activa si ya está guardada, y en el diseño antiguo si no.

Contrato del widget nuevo: `week_content` (rótulo «Publicaciones de la semana», tipo lista, `dataKeys: ["weekContent"]`); `weekContent` devuelve `{ weekContent: { clients: { clientId, name, items: { id, title, date, publishStatus }[] }[] } }`, vacío si la persona no tiene permiso de Contenido; cada fila enlaza a `/contenido/<clientId>`.

## 4. Modelo de datos y flujo
```prisma
model DashboardView {
  id             String   @id @default(cuid())
  userId         String
  organizationId String
  name           String   @db.VarChar(30)
  nameKey        String   @db.VarChar(30)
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
// DashboardPreference: + activeViewId String?   (sin relación: si la vista no existe, se usa la primera)
```
- **Aditiva y reversible:** `CREATE TABLE` + `ALTER TABLE … ADD COLUMN activeViewId NULL`. Marcha atrás: `DROP TABLE DashboardView` y quitar la columna; el diseño antiguo sigue intacto porque nunca se toca.
- **Lectura (`app/page.tsx`):** una `findMany` de vistas con `take: MAX_VIEWS` ordenada por `position, createdAt` y la `findUnique` de la preferencia, en paralelo, dentro de `withDbFallback`. Sin filas → vistas virtuales. Con fallo de lectura → diseño por defecto y selector oculto (AC11).
- **Tope bajo concurrencia:** crear cuenta las filas dentro de la misma transacción y falla con 422 si ya hay 8; el índice único cubre nombres duplicados a nivel de BD.
- **Cambio de vista en el cliente:** el servidor manda los diseños de todas las vistas (JSON pequeño) y los datos solo de la activa. Al cambiar, el cliente pide con `/api/dashboard-data` las claves que aún no tiene, y registra la vista activa con `PUT …/active` (con la misma espera de 500 ms que el guardado de diseño).

## 5. Estrategia de pruebas (por criterio de aceptación)
| AC | Qué prueba | Nivel | Qué se simula |
|---|---|---|---|
| AC1, AC2 | `resolveViews` con y sin diseño antiguo → «Mi día» = antiguo / partida | unidad (`src/lib/dashboard-views.test.ts`) | nada |
| AC3, AC7 | `saveLayout` solo cambia la vista pedida; crear «desde Ventas» copia y no comparte arrays | unidad del servicio con almacén en memoria | Prisma |
| AC4 | `pickActiveView` con id válido, inválido y nulo; `setActive` guarda | unidad | Prisma |
| AC5, AC6 | `canDeleteView`, `canCreateView`, y el servicio devuelve 422 en los límites | unidad | Prisma |
| AC8, AC12, AC13 | `validateViewName`: vacío, espacios, 31 caracteres, «ventas» vs «Ventas», « Ventas » | unidad | nada |
| AC9 | `restore` devuelve la vista de partida a `presetLayout` y no toca otras | unidad del servicio | Prisma |
| AC14 | tras borrar una de partida, crear con su nombre y punto de partida funciona | unidad del servicio | Prisma |
| AC10, AC15 | `weekRange` (lunes–domingo, cambio de zona, domingo noche); `weekContent` agrupa por cliente y devuelve vacío sin permiso | unidad con datos fijos | Prisma |
| AC11 | contrato de `app/page.tsx`: lectura de vistas dentro de `withDbFallback` y selector oculto en error | contrato de código | nada |
| AC16 | contrato del componente (objetivos `min-h-11`, desplazamiento interno `overflow-x-auto`, sin truncado) + medición en el navegador a 375 px | contrato + navegador | — |
| Todos | migración probada en una base local con diseños guardados (antes/después igual en «Mi día») | integración en BD local | — |

## 6. Secuencia y dependencias
T001 y T003 son independientes (archivos distintos). T002 (esquema) puede ir en paralelo con ambas. T004 necesita T001 y T002. T005 necesita T004. T006 necesita T001. T007 necesita T005 y T006. T008 y T009 cierran.

## 7. Riesgos y decisiones abiertas (ordenados)
1. **Datos de producción.** Un fallo en el SQL o en la materialización afecta a todas las personas. *Mitigación:* migración solo aditiva, aplicada por la dueña; la materialización es transaccional y nunca borra `DashboardPreference`; prueba en la copia local con diseños reales antes de entregar; revisión de tres refutadores (tier 2).
2. **Carrera al crear la octava vista.** Dos peticiones a la vez podrían pasar de 8. *Mitigación:* conteo dentro de transacción; riesgo residual bajo (una persona, dos pestañas).
3. **Páginas abiertas con el código viejo** que llaman a `PATCH /api/dashboard-preferences`. *Mitigación:* la ruta se mantiene y escribe en la vista activa si ya existe.
4. **Peso de Inicio.** Una consulta más por carga. *Mitigación:* va en paralelo con la preferencia, con `take: 8`; se mide con el servidor de desarrollo antes y después.
5. **Selector en móvil.** Es un control más arriba, donde ya están el avatar y el lápiz. *Mitigación:* fila con desplazamiento interno de 44 px de alto; se mide en el navegador (T008).
6. **Decisión que queda para `implement`:** el menú de la vista (renombrar, restaurar, borrar) es un menú desplegable o un diálogo. Se resuelve con el patrón de menú que ya usa el CRM; no cambia el contrato.

## Tasks
<!-- generated by tasks on 2026-12-19; IDs are stable, do not renumber -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
|---|---|---|---|---|---|---|
| T001 | [P] | Crear `src/lib/dashboard-views.ts` con tipos, `presetLayout`, nombres, tope y `resolveViews`/`pickActiveView` | `node --test src/lib/dashboard-views.test.ts` verde (primero rojo por aserción con stub) | — | AC1, AC2, AC4, AC5, AC6, AC8, AC12, AC13 | 1 |
| T002 | [P] | Añadir `DashboardView` y `DashboardPreference.activeViewId` a `schema.prisma` y `prisma/add_dashboard_views.sql` | `npx prisma validate` y `prisma generate` sin errores; SQL aplicado en la copia local (host local comprobado) y `DESCRIBE` muestra tabla y columna | — | AC1–AC9 | 2 |
| T003 | [P] | Widget `week_content`, fetcher `weekContent`, `weekRange` y permiso de Contenido | `node --test src/lib/week-range.test.ts src/lib/dashboard-data-contract.test.ts` verdes; el widget aparece en `WIDGET_MAP` con rótulo «Publicaciones de la semana» | — | AC10, AC15 | 1 |
| T004 | | Servicio y rutas `dashboard-views` (`ensureViews`, crear, renombrar, borrar, restaurar, activa, guardar diseño) y ajuste de `PATCH /api/dashboard-preferences` | `node --test src/lib/dashboard-views-service.test.ts` verde; contrato de rutas: zod, auth, `take: MAX_VIEWS`, 409/422 | T001, T002 | AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC12, AC13, AC14 | 2 |
| T005 | | `app/page.tsx` y props de `DashboardCustomizer` leen vistas con respaldo | contrato `inicio-vistas-contract.test.ts` (lectura en `withDbFallback`, selector oculto en error) verde; `npx tsc --noEmit` sin errores nuevos | T004 | AC1, AC2, AC4, AC11 | 1 |
| T006 | | `DashboardViewSwitcher` y `NewViewDialog` (selector, menú, creación con punto de partida) | contrato del componente verde (`min-h-11`, `overflow-x-auto`, teclado, `role="status"` en avisos); sin `any` nuevos | T001 | AC6, AC7, AC9, AC14, AC16 | 1 |
| T007 | | Conectar `DashboardCustomizer`: guardar en la vista activa, cambiar de vista con datos, recordar la última | prueba de contrato de guardado por vista + `npm test` verde; en el navegador cambiar de vista conserva las otras (AC3) | T005, T006 | AC3, AC4, AC7 | 1 |
| T008 | | Verificación en navegador y contra la copia local: capturas 1440×900 y 375×812, teclado, antes/después de la migración, peso de la página | capturas y salida en `02-DOCS/wiki/sdd/verifications/inicio-vistas-<fecha>.md`; AC1 y AC16 comprobados con datos reales | T007 | AC1, AC11, AC16 | 1 |
| T009 | | Cierre: `rsc risk`, revisión final, `decisions.md`, wiki y `/impeccable critique` | `npm test`, `npx tsc --noEmit`, `npx eslint …` (≤ 621), `npm run build` verdes; `review` del rama completa; fila en `decisions.md` | T008 | todos | — |

**T001 — Interfaces**
- Consumes: `DEFAULT_WIDGETS`, `DEFAULT_TABS`, `WIDGET_MAP` (`src/lib/dashboardWidgets.tsx`, `dashboardTabs.tsx`); un `ViewRow = { id: string; name: string; preset: PresetKey | null; widgets: unknown; tabs: unknown; position: number }`.
- Produces: las firmas de §3. `resolveViews` filtra ids inexistentes con `WIDGET_MAP`/`TAB_MAP`; sin filas devuelve las tres vistas virtuales con ids `preset:<clave>`; `presetLayout("mi-dia")` = cifras `tasks_pending`, `appointments_upcoming`, `followups_overdue` y listas `google_calendar_events`, `followups_overdue_list` (ver tabla de la spec con los ids reales).

**T004 — Interfaces**
- Consumes: T001 (`validateViewName`, `canCreateView`, `canDeleteView`, `presetLayout`), modelos de T002, `prisma` de `src/lib/db.ts`.
- Produces: las rutas de §3 y `export interface ViewStore` (inyectable: `list(user, org)`, `insertMany`, `update`, `remove`, `setActive`) para probar sin base.

**T006 — Interfaces**
- Consumes: `DashboardViewDTO` y `MAX_VIEWS` de T001; `useDialog`, `buttonClass`, `iconButtonClass` de `src/components/ui`.
- Produces: `<DashboardViewSwitcher views activeId disabled onSelect onCreate onRename onRestore onDelete />` y `<NewViewDialog open views onClose onSubmit />`, que no hacen red: reciben callbacks.

## Review Workload Forecast

| Dimension | Forecast | Why |
|---|---|---|
| Estimated changed lines | 900–1300 | esquema, SQL, servicio, 5 rutas, selector y diálogo, widget, tests |
| Files / areas | ~25: `prisma/`, `src/lib/`, `app/api/dashboard-views/`, `app/page.tsx`, `src/components/dashboard/`, tests, wiki | esquema + API + UI |
| Risk | máx. tier 2 (T002, T004: esquema y escrituras de datos); el resto tier 1 | tres refutadores en T002 y T004; fusión con aprobación humana |
| Suggested delivery | `autochain` en una rama `inicio-vistas`, en 3 tandas: (1) T001–T003, (2) T004–T005, (3) T006–T009 | supera el presupuesto de 400 líneas y toca esquema; cada tanda se revisa por separado |
