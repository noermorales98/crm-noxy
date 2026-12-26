/**
 * Peticiones de Docs desde la pantalla. Nunca lanzan: un fallo de red o del servidor vuelve como `{ ok: false }`
 * con un texto listo para enseñar, para que ningún fallo se quede callado.
 */
export type KbResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; body?: unknown };

const OFFLINE = "Sin conexión";

export async function kbRequest<T>(url: string, fallback: string, init?: { method?: string; body?: unknown; keepalive?: boolean }): Promise<KbResult<T>> {
  try {
    const res = await fetch(url, {
      method: init?.method ?? "GET",
      ...(init?.keepalive ? { keepalive: true } : {}),
      ...(init?.body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(init.body) }),
    });
    const body: unknown = res.status === 204 ? null : await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: body as T };
    return { ok: false, status: res.status, error: fallback, body };
  } catch {
    return { ok: false, status: 0, error: `${fallback}. ${OFFLINE}` };
  }
}

export type KbCreated = { id: string; title: string; isFolder: boolean; parentId: string | null };

export const createKbPage = (input: { isFolder: boolean; parentId: string | null; clientId?: string }) =>
  kbRequest<KbCreated>("/api/kb", input.isFolder ? "No se creó la carpeta" : "No se creó la página", {
    method: "POST",
    body: { title: input.isFolder ? "Nueva carpeta" : "Sin título", isFolder: input.isFolder, ...(input.parentId ? { parentId: input.parentId } : {}), ...(input.clientId ? { clientId: input.clientId } : {}) },
  });

/** A la papelera. `withContents`: también lo de dentro; si no, sube a donde estaba. */
export const deleteKbPage = (id: string, withContents: boolean, keepalive = false) =>
  kbRequest<null>(`/api/kb/${id}${withContents ? "?contenido=borrar" : ""}`, "No se eliminó", { method: "DELETE", keepalive });

export const moveKbPage = (id: string, parentId: string | null, index: number) =>
  kbRequest<{ ok: true }>("/api/kb/move", "No se movió", { method: "POST", body: { id, parentId, index } });

export const renameKbPage = (id: string, title: string) =>
  kbRequest<{ ok: true; version?: string }>(`/api/kb/${id}`, "No se cambió el nombre", { method: "PATCH", body: { title } });

/** Avisa al editor abierto de que su título cambió desde otro sitio (el árbol o una lista). */
export const KB_RENAMED_EVENT = "kb:renamed";
export type KbRenamedDetail = { id: string; title: string };
