import { isMissingSchemaError } from "./db-errors.ts";
import { saveLayout, type ViewStore } from "./dashboard-views-service.ts";
import { pickActiveView, resolveViews, type Ctx } from "./dashboard-views.ts";

/**
 * PATCH antiguo de preferencias: si la persona ya tiene vistas guardadas, el diseño va a su vista activa.
 * Devuelve null cuando no hay vistas (o la tabla aún no existe): quien llama escribe en el diseño antiguo.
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
    await saveLayout(store, ctx, active.id, layout);
    return layout;
  } catch (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }
}
