import type { DashboardViewDTO, StartFrom, ViewResult } from "./dashboard-views.ts";

export type ViewsState = { views: DashboardViewDTO[]; activeId: string };
export type ViewFailure = { error: string };
export type ViewOutcome = ViewResult | ViewFailure;
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const DATA_BATCH_SIZE = 12;

/** Claves de datos que aún faltan para pintar los widgets (y pestañas) de una vista; sin repetir. */
export function missingDataKeys(
  widgetIds: readonly string[],
  data: object,
  widgetMap: Record<string, { dataKeys: readonly string[] } | undefined>,
  tabIds: readonly string[] = [],
  tabMap: Record<string, { dataKey: string } | undefined> = {},
): string[] {
  const wanted = [
    ...widgetIds.flatMap((id) => widgetMap[id]?.dataKeys ?? []),
    ...tabIds.flatMap((id) => {
      const key = tabMap[id]?.dataKey;
      return key ? [key] : [];
    }),
  ];
  return [...new Set(wanted)].filter((key) => (data as Record<string, unknown>)[key] === undefined);
}

/** Tandas de como máximo `size` elementos (el endpoint rechaza más de 12 claves). */
export function chunk<T>(keys: readonly T[], size = DATA_BATCH_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < keys.length; i += size) out.push(keys.slice(i, i + size));
  return out;
}

/** Estado nuevo tras una respuesta del servidor: ids reales en lugar de `preset:*` y vista activa re-resuelta. */
export function applyViewResult(state: ViewsState, result: ViewResult): ViewsState {
  const { views } = result;
  if (views.some((v) => v.id === state.activeId)) return { views, activeId: state.activeId };
  if (state.activeId.startsWith("preset:")) {
    const key = state.activeId.slice("preset:".length);
    const match = views.find((v) => v.preset === key);
    if (match) return { views, activeId: match.id };
  }
  return { views, activeId: views.some((v) => v.id === result.activeId) ? result.activeId : (views[0]?.id ?? result.activeId) };
}

const BASE = "/api/dashboard-views";

function isViewResult(value: unknown): value is ViewResult {
  if (typeof value !== "object" || value === null) return false;
  const v = value as { views?: unknown; activeId?: unknown };
  return Array.isArray(v.views) && v.views.length > 0 && typeof v.activeId === "string";
}

async function bodyError(res: Response): Promise<string | null> {
  try {
    const body: unknown = await res.json();
    if (typeof body === "object" && body !== null && typeof (body as { error?: unknown }).error === "string") {
      return (body as { error: string }).error;
    }
  } catch {
    // sin cuerpo legible
  }
  return null;
}

async function failureFor(res: Response): Promise<ViewFailure> {
  if (res.status === 400 || res.status === 409 || res.status === 422) {
    return { error: (await bodyError(res)) ?? "No se pudo completar. Revisa los datos." };
  }
  if (res.status === 503) return { error: "Las vistas no están disponibles ahora" };
  if (res.status === 404) return { error: "Esa vista ya no existe. Recarga la página." };
  if (res.status === 401) return { error: "Tu sesión terminó. Vuelve a entrar." };
  return { error: "No se pudo completar. Intenta de nuevo." };
}

export type ViewsClient = {
  create(input: { name: string; from: StartFrom; copyOf?: string }): Promise<ViewOutcome>;
  rename(id: string, name: string): Promise<ViewOutcome>;
  restore(id: string): Promise<ViewOutcome>;
  remove(id: string): Promise<ViewOutcome>;
  saveLayout(id: string, layout: { widgets: string[]; tabs: string[] }, keepalive?: boolean): Promise<ViewOutcome>;
  setActive(id: string, keepalive?: boolean): Promise<ViewOutcome>;
};

/** Cliente de las rutas de vistas con `fetch` inyectado; nunca lanza: devuelve el resultado o `{ error }` en español. */
export function createViewsClient(fetchImpl: FetchLike): ViewsClient {
  async function call(method: string, path: string, body?: unknown, keepalive = false): Promise<ViewOutcome> {
    const init: RequestInit = { method, cache: "no-store" };
    if (body !== undefined) {
      init.headers = { "Content-Type": "application/json" };
      init.body = JSON.stringify(body);
    }
    if (keepalive) init.keepalive = true;
    let res: Response;
    try {
      res = await fetchImpl(path, init);
    } catch {
      return { error: "Sin conexión. Intenta de nuevo." };
    }
    if (!res.ok) return failureFor(res);
    try {
      const json: unknown = await res.json();
      if (isViewResult(json)) return json;
    } catch {
      // cae al error genérico
    }
    return { error: "No se pudo completar. Intenta de nuevo." };
  }
  const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
  return {
    create: (input) => call("POST", BASE, input),
    rename: (id, name) => call("PATCH", one(id), { name }),
    restore: (id) => call("PATCH", one(id), { restore: true }),
    remove: (id) => call("DELETE", one(id)),
    saveLayout: (id, layout, keepalive) => call("PATCH", one(id), layout, keepalive),
    setActive: (id, keepalive) => call("PUT", `${BASE}/active`, { id }, keepalive),
  };
}

/** Pide las claves de datos en tandas; devuelve lo recibido y las claves de las tandas que fallaron (para «Reintentar»). */
export async function loadDataKeys(
  fetchImpl: FetchLike,
  keys: readonly string[],
): Promise<{ data: Record<string, unknown>; failedKeys: string[] }> {
  const data: Record<string, unknown> = {};
  const failedKeys: string[] = [];
  await Promise.all(
    chunk(keys).map(async (batch) => {
      try {
        const res = await fetchImpl(`/api/dashboard-data?keys=${batch.join(",")}`, { cache: "no-store" });
        if (!res.ok) throw new Error("data failed");
        Object.assign(data, (await res.json()) as Record<string, unknown>);
      } catch {
        failedKeys.push(...batch);
      }
    }),
  );
  return { data, failedKeys: keys.filter((k) => failedKeys.includes(k)) };
}
