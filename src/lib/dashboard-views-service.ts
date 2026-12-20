import {
  ViewError,
  canCreateView,
  canDeleteView,
  nameKey,
  nextActiveAfterDelete,
  pickActiveView,
  resolveViews,
  startingLayout,
  validateViewName,
  type Ctx,
  type DashboardViewDTO,
  type NewRow,
  type StartFrom,
  type ViewResult,
  type ViewRow,
} from "./dashboard-views.ts";

export class ViewConflict extends Error {
  constructor() {
    super("view-conflict");
    this.name = "ViewConflict";
  }
}

export interface ViewStore {
  transaction<T>(fn: (tx: ViewStore) => Promise<T>): Promise<T>;
  /**
   * Bloquea a la persona hasta el fin de la transacción (asegura su fila de preferencias y la toma FOR UPDATE).
   * Debe ser lo primero que se llama dentro de la transacción: así el conteo se lee tras ganar el bloqueo.
   */
  lock(userId: string, orgId: string, fallback: { widgets: string[]; tabs: string[] }): Promise<void>;
  list(userId: string, orgId: string): Promise<ViewRow[]>;
  legacy(userId: string, orgId: string): Promise<{ widgets: unknown; tabs: unknown; activeViewId: string | null } | null>;
  /** Vista activa guardada, leída aparte: si la columna aún no existe devuelve null. */
  activeViewId(userId: string, orgId: string): Promise<string | null>;
  insertMany(userId: string, orgId: string, rows: NewRow[]): Promise<void>;
  update(
    userId: string,
    orgId: string,
    id: string,
    patch: Partial<{ name: string; nameKey: string; widgets: string[]; tabs: string[] }>,
  ): Promise<number>;
  remove(userId: string, orgId: string, id: string): Promise<number>;
  setActive(userId: string, orgId: string, id: string, fallback: { widgets: string[]; tabs: string[] }): Promise<void>;
}

type Snapshot = { views: DashboardViewDTO[]; activeId: string };

const PRESET_PREFIX = "preset:";

function fallbackLayout(ctx: Ctx): { widgets: string[]; tabs: string[] } {
  return { widgets: [...ctx.catalog.defaultWidgets], tabs: [...ctx.catalog.defaultTabs] };
}

/** Lee las vistas; si la persona aún no tiene filas, las materializa (idempotente). */
async function load(tx: ViewStore, ctx: Ctx): Promise<Snapshot> {
  const [rows, legacy] = await Promise.all([tx.list(ctx.userId, ctx.orgId), tx.legacy(ctx.userId, ctx.orgId)]);
  if (rows.length === 0) {
    const virtual = resolveViews([], legacy, ctx.catalog);
    const toInsert: NewRow[] = virtual.map((v) => ({
      name: v.name,
      nameKey: nameKey(v.name),
      preset: v.preset,
      widgets: [...v.widgets],
      tabs: [...v.tabs],
      position: v.position,
    }));
    await tx.insertMany(ctx.userId, ctx.orgId, toInsert);
    return snapshot(await tx.list(ctx.userId, ctx.orgId), legacy, ctx);
  }
  return snapshot(rows, legacy, ctx);
}

function snapshot(rows: ViewRow[], legacy: { widgets: unknown; tabs: unknown; activeViewId: string | null } | null, ctx: Ctx): Snapshot {
  const views = resolveViews(rows, legacy, ctx.catalog);
  return { views, activeId: pickActiveView(views, legacy?.activeViewId).id };
}

async function result(tx: ViewStore, ctx: Ctx): Promise<ViewResult> {
  const [rows, legacy] = await Promise.all([tx.list(ctx.userId, ctx.orgId), tx.legacy(ctx.userId, ctx.orgId)]);
  return snapshot(rows, legacy, ctx);
}

function findTarget(views: DashboardViewDTO[], id: string): DashboardViewDTO {
  const target = id.startsWith(PRESET_PREFIX)
    ? views.find((v) => v.preset === id.slice(PRESET_PREFIX.length))
    : views.find((v) => v.id === id);
  if (!target) throw new ViewError("not-found");
  return target;
}

/** Ejecuta una acción en una transacción; ante una carrera (P2002) repite una vez releyendo. */
async function run(store: ViewStore, ctx: Ctx, action: (tx: ViewStore, state: Snapshot) => Promise<void>): Promise<ViewResult> {
  const attempt = () =>
    store.transaction(async (tx) => {
      await tx.lock(ctx.userId, ctx.orgId, fallbackLayout(ctx));
      const state = await load(tx, ctx);
      await action(tx, state);
      return result(tx, ctx);
    });
  try {
    return await attempt();
  } catch (error) {
    if (!(error instanceof ViewConflict)) throw error;
    return attempt();
  }
}

export async function ensureViews(store: ViewStore, ctx: Ctx): Promise<ViewResult> {
  return run(store, ctx, async () => {});
}

export async function createView(store: ViewStore, ctx: Ctx, input: { name: string; from: StartFrom; copyOf?: string }): Promise<ViewResult> {
  return run(store, ctx, async (tx, { views }) => {
    if (!canCreateView(views.length)) throw new ViewError("limit");
    const check = validateViewName(input.name, views);
    if (!check.ok) throw new ViewError("name", check.reason);
    // Copia de una vista existente (F10): mismos widgets y pestañas, en arrays propios.
    const source = input.copyOf ? findTarget(views, input.copyOf) : null;
    const layout = source ? { widgets: [...source.widgets], tabs: [...source.tabs] } : startingLayout(input.from, ctx.catalog.defaultTabs);
    const position = views.reduce((max, v) => Math.max(max, v.position), -1) + 1;
    await tx.insertMany(ctx.userId, ctx.orgId, [
      { name: check.name, nameKey: nameKey(check.name), preset: null, widgets: layout.widgets, tabs: layout.tabs, position },
    ]);
  });
}

export async function renameView(store: ViewStore, ctx: Ctx, id: string, name: string): Promise<ViewResult> {
  return run(store, ctx, async (tx, { views }) => {
    const target = findTarget(views, id);
    const check = validateViewName(name, views, target.id);
    if (!check.ok) throw new ViewError("name", check.reason);
    const changed = await tx.update(ctx.userId, ctx.orgId, target.id, { name: check.name, nameKey: nameKey(check.name) });
    if (changed === 0) throw new ViewError("not-found");
  });
}

export async function deleteView(store: ViewStore, ctx: Ctx, id: string): Promise<ViewResult> {
  return run(store, ctx, async (tx, { views, activeId }) => {
    const target = findTarget(views, id);
    if (!canDeleteView(views.length)) throw new ViewError("last");
    const removed = await tx.remove(ctx.userId, ctx.orgId, target.id);
    if (removed === 0) throw new ViewError("not-found");
    if (target.id === activeId) {
      await tx.setActive(ctx.userId, ctx.orgId, nextActiveAfterDelete(views, target.id), fallbackLayout(ctx));
    }
  });
}

export async function restoreView(store: ViewStore, ctx: Ctx, id: string): Promise<ViewResult> {
  return run(store, ctx, async (tx, { views }) => {
    const target = findTarget(views, id);
    if (!target.preset) throw new ViewError("not-restorable");
    const layout = startingLayout(target.preset, ctx.catalog.defaultTabs);
    const changed = await tx.update(ctx.userId, ctx.orgId, target.id, layout);
    if (changed === 0) throw new ViewError("not-found");
  });
}

export async function saveLayout(
  store: ViewStore,
  ctx: Ctx,
  id: string,
  layout: { widgets: string[]; tabs: string[] },
): Promise<ViewResult> {
  const widgets = [...new Set(layout.widgets)].filter((w) => ctx.catalog.widgetIds.has(w));
  const tabs = [...new Set(layout.tabs)].filter((t) => ctx.catalog.tabIds.has(t));
  return run(store, ctx, async (tx, { views }) => {
    const target = findTarget(views, id);
    const changed = await tx.update(ctx.userId, ctx.orgId, target.id, { widgets, tabs });
    if (changed === 0) throw new ViewError("not-found");
  });
}

export async function setActiveView(store: ViewStore, ctx: Ctx, id: string): Promise<ViewResult> {
  return run(store, ctx, async (tx, { views }) => {
    const target = findTarget(views, id);
    await tx.setActive(ctx.userId, ctx.orgId, target.id, fallbackLayout(ctx));
  });
}
