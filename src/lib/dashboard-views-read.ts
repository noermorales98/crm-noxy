import { pickActiveView, resolveViews, type Ctx, type DashboardViewDTO } from "./dashboard-views.ts";
import type { ViewStore } from "./dashboard-views-service.ts";
import { isDbUnavailableError, isMissingSchemaError } from "./db-errors.ts";

export type ReadViewsResult = { views: DashboardViewDTO[] | null; activeId: string | null };

type Legacy = { widgets: unknown; tabs: unknown } | null;

/**
 * Lectura de vistas al abrir Inicio. Solo lee: no materializa ni escribe.
 * Cualquier error de las lecturas de vistas => `views: null` (Inicio sigue con el diseño antiguo).
 * Esquema ausente (P2021/P2022) o base caída pasan en silencio; el resto se registra con console.error.
 * `legacy` puede ser una promesa: las consultas de vistas corren en paralelo con la lectura del diseño antiguo.
 */
export async function readViews(
  store: Pick<ViewStore, "list" | "activeViewId">,
  ctx: Ctx,
  legacy: Legacy | Promise<Legacy>,
): Promise<ReadViewsResult> {
  const reads = Promise.all([store.list(ctx.userId, ctx.orgId), store.activeViewId(ctx.userId, ctx.orgId)]).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => {
      if (!isMissingSchemaError(error) && !isDbUnavailableError(error)) console.error("[inicio] readViews", error);
      return { ok: false as const };
    },
  );
  const [result, old] = await Promise.all([reads, legacy]);
  if (!result.ok) return { views: null, activeId: null };
  const [rows, activeViewId] = result.value;
  const views = resolveViews(rows, old, ctx.catalog);
  return { views, activeId: pickActiveView(views, activeViewId).id };
}
