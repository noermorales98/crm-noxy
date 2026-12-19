import { nameKey, nextActiveAfterDelete, type DashboardViewDTO, type ViewResult } from "./dashboard-views.ts";
import { applyViewResult, type ViewOutcome, type ViewsState } from "./dashboard-views-client.ts";

/** Estado de vistas del cliente como funciones puras: el componente solo las encadena. */
export type Layout = { widgets: string[]; tabs: string[] };
export type FailedSave = { viewId: string; layout: Layout };

/** La vista indicada refleja el diseño local (lo editado), aunque el guardado siga en vuelo o haya fallado. */
export function withLocalLayout(state: ViewsState, viewId: string, layout: Layout): ViewsState {
  if (!state.views.some((v) => v.id === viewId)) return state;
  return {
    ...state,
    views: state.views.map((v) => (v.id === viewId ? { ...v, widgets: [...layout.widgets], tabs: [...layout.tabs] } : v)),
  };
}

/** Una respuesta más vieja que la última aplicada no reemplaza la lista. */
export function shouldApply(seqSent: number, latestApplied: number): boolean {
  return seqSent >= latestApplied;
}

/** Id de la vista recién creada, buscada por nombre normalizado. */
export function afterCreate(result: ViewResult, name: string): string | null {
  const key = nameKey(name);
  return result.views.find((v) => nameKey(v.name) === key)?.id ?? null;
}

// Decisión: tras crear se ABRE la vista nueva (la persona la acaba de pedir y puede volver con un clic).
export function stateAfterCreate(state: ViewsState, result: ViewResult, name: string): ViewsState {
  const applied = applyViewResult(state, result);
  const id = afterCreate(result, name);
  return id ? { views: applied.views, activeId: id } : applied;
}

/** Tras borrar se elige la vista relativa a la que está en pantalla; no se adopta la activa del servidor. */
export function stateAfterDelete(state: ViewsState, result: ViewResult, deletedId: string): ViewsState {
  const nextId = deletedId === state.activeId ? nextActiveAfterDelete(state.views, deletedId) : state.activeId;
  return applyViewResult({ views: state.views, activeId: nextId }, result);
}

/** Id real de una vista: el mismo si existe, o el de su preset materializado (`preset:ventas`). */
export function resolveViewId(views: DashboardViewDTO[], id: string): string | null {
  if (views.some((v) => v.id === id)) return id;
  if (id.startsWith("preset:")) {
    const key = id.slice("preset:".length);
    return views.find((v) => v.preset === key)?.id ?? null;
  }
  return null;
}

/** Clave estable del botón: no cambia cuando `preset:ventas` se materializa, así el foco no se pierde. */
export function viewKey(view: DashboardViewDTO): string {
  return view.preset ?? view.id;
}

/** Un fallo viejo se registra salvo que un guardado más nuevo de la misma vista ya lo sustituya. */
export function shouldRecordFailure(opts: { failedViewId: string; isLatest: boolean; latestViewId: string }): boolean {
  return opts.isLatest || opts.failedViewId !== opts.latestViewId;
}

export function failureNotice(failed: FailedSave | null, views: DashboardViewDTO[], activeId: string): string {
  const base = "No se guardó tu cambio";
  if (!failed) return base;
  const id = resolveViewId(views, failed.viewId);
  const view = id ? views.find((v) => v.id === id) : undefined;
  if (!view || view.id === activeId) return base;
  return `${base} en «${view.name}»`;
}

/** Recordar la vista elegida: un reintento si falla; no es dato crítico, así que nunca lanza ni molesta. */
export async function rememberView(setActive: (id: string) => Promise<ViewOutcome>, id: string): Promise<ViewOutcome> {
  let last: ViewOutcome = { error: "No se pudo recordar la vista" };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      last = await setActive(id);
    } catch {
      last = { error: "No se pudo recordar la vista" };
    }
    if (!("error" in last)) return last;
  }
  return last;
}
