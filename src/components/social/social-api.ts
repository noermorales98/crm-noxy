export type SocialAccount = { id: string; network: string; name: string; status: string; contentClientId: string };
export type PostTarget = { id: string; status: string; permalink: string | null; error: string | null; outcomeUnknown: boolean; account: { id: string; network: string; name: string } };
export type SocialPost = { id: string; captionBase: string; status: string; scheduledAt: string | null; createdAt: string; publishedAt: string | null; targets: PostTarget[] };
export type Usage = { used: number; max: number; percent: number; retained: number };
export type ApiResult<T> = { ok: boolean; status: number; data: T };

/** fetch que nunca lanza: devuelve `{ ok, status, data }` y un cuerpo vacío si no era JSON. */
export async function api<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} as T };
  }
}

export const errorText = (d: unknown, fallback: string): string => {
  const o = (d ?? {}) as { message?: unknown; error?: unknown };
  return typeof o.message === "string" ? o.message : typeof o.error === "string" ? o.error : fallback;
};

export const formatBytes = (n: number): string => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2).replace(".", ",")} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
