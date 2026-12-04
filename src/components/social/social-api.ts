import type { MetaErrorDetail } from "@/src/lib/social/meta-error-detail";
export type SocialAccount = { id: string; network: string; name: string; status: string; contentClientId: string };
export type PostTarget = { id: string; status: string; permalink: string | null; error: string | null; outcomeUnknown: boolean; failKind?: string | null; nextCheckAt?: string | null; errorDetail?: MetaErrorDetail | null; account: { id: string; network: string; name: string } };
export type SocialPost = { id: string; captionBase: string; kind?: string; contentItemId?: string | null; status: string; scheduledAt: string | null; createdAt: string; publishedAt: string | null; targets: PostTarget[] };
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

/** Un error listo para mostrar: qué se intentaba, qué respondió el servidor y, si el servidor lo dio, qué falta. */
export type UiError = { context: string; status: number; code?: string; missing?: string[]; detail?: string };
export function toUiError(context: string, r: ApiResult<unknown>): UiError {
  const d = (r.data ?? {}) as { code?: unknown; missing?: unknown; error?: unknown; message?: unknown };
  const detail = typeof d.message === "string" ? d.message : typeof d.error === "string" ? d.error : undefined;
  return {
    context,
    status: r.status,
    code: typeof d.code === "string" ? d.code : undefined,
    missing: Array.isArray(d.missing) ? d.missing.filter((m): m is string => typeof m === "string") : undefined,
    detail,
  };
}

export const errorText = (d: unknown, fallback: string): string => {
  const o = (d ?? {}) as { message?: unknown; error?: unknown };
  return typeof o.message === "string" ? o.message : typeof o.error === "string" ? o.error : fallback;
};

export const formatBytes = (n: number): string => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2).replace(".", ",")} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Sube el archivo con progreso (fetch no informa el avance de una subida). Devuelve `null` si salió bien o el estado HTTP (0 = sin conexión). */
export function uploadWithProgress(url: string, headers: Record<string, string>, file: File, onProgress: (fraction: number) => void): Promise<number | null> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300 ? null : xhr.status);
    xhr.onerror = () => resolve(0);
    xhr.send(file);
  });
}

export type VideoMeta = { width: number; height: number; durationSec: number };
/** Lee duración y medidas del video en el navegador; `null` si no se puede leer (el servidor lo rechazará con un motivo). */
export function readVideoMeta(url: string): Promise<VideoMeta | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (m: VideoMeta | null) => { v.removeAttribute("src"); v.load(); resolve(m); };
    v.onloadedmetadata = () => (Number.isFinite(v.duration) && v.duration > 0 && v.videoWidth > 0 ? done({ width: v.videoWidth, height: v.videoHeight, durationSec: v.duration }) : done(null));
    v.onerror = () => done(null);
    v.src = url;
  });
}
