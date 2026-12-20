import { isMissingSchemaError } from "./db-errors.ts";
import { ViewConflict, saveLayout, type ViewStore } from "./dashboard-views-service.ts";
import { ViewError, pickActiveView, resolveViews, type Ctx } from "./dashboard-views.ts";

/**
 * PATCH antiguo de preferencias: si la persona ya tiene vistas guardadas, el diseño va a su vista activa.
 * Devuelve el diseño que quedó guardado (ya filtrado y sin duplicados).
 * Devuelve null cuando no hay vistas, la tabla aún no existe o la vista activa se perdió en una carrera
 * (not-found / ViewConflict): quien llama escribe en el diseño antiguo.
 */
export async function saveToActiveView(
  store: ViewStore,
  ctx: Ctx,
  patch: { widgets?: string[]; tabs?: string[] },
): Promise<{ widgets: string[]; tabs: string[] } | null> {
  try {
    const rows = await store.list(ctx.userId, ctx.orgId);
    if (rows.length === 0) return null;
    const legacy = await store.legacy(ctx.userId, ctx.orgId);
    const views = resolveViews(rows, legacy, ctx.catalog);
    const active = pickActiveView(views, legacy?.activeViewId);
    const layout = { widgets: patch.widgets ?? active.widgets, tabs: patch.tabs ?? active.tabs };
    const result = await saveLayout(store, ctx, active.id, layout);
    const saved = result.views.find((v) => v.id === active.id);
    return saved ? { widgets: saved.widgets, tabs: saved.tabs } : layout;
  } catch (error) {
    if (isMissingSchemaError(error) || error instanceof ViewConflict) return null;
    if (error instanceof ViewError && error.code === "not-found") return null;
    throw error;
  }
}
