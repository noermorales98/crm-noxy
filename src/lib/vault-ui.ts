/** Cliente tal como lo listan la Bóveda, su barra lateral y su buscador. Nunca lleva contraseñas. */
export type VaultClient = {
  id: string;
  name: string;
  company: string | null;
  companyId: string | null;
  contactId: string | null;
  /** Sale también en Suscripciones; si no, solo vive en la Bóveda. */
  listed: boolean;
  entries: number;
  /** Cobros guardados; `null` si quien mira no tiene permiso para verlos. */
  payments: number | null;
  /** Último cambio en sus accesos (ISO), o `null` si no tiene. */
  updatedAt: string | null;
};

/** Sin tildes ni mayúsculas: «clinica» encuentra «Clínica». */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function matchesText(query: string, ...fields: (string | null | undefined)[]): boolean {
  const needle = foldText(query);
  return !needle || fields.some((field) => field && foldText(field).includes(needle));
}

/**
 * Dirección que se puede abrir, o `null` si solo se puede mostrar como texto. «sitio.com» se abre con https;
 * lo que no es una página web (ftp://, javascript:, un usuario suelto) no se enlaza.
 */
export function vaultHref(url: string | null | undefined): string | null {
  const text = url?.trim().replace(/^\/\//, "");
  if (!text) return null;
  if (/^(javascript|data|vbscript|file|blob|mailto|tel):/i.test(text)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  // Sin «https://», un correo, un @usuario con punto o un teléfono abrirían la web de un desconocido.
  if (!hasScheme && (/^[^/]*@/.test(text) || !/[a-z]|^\d+\.\d+\.\d+\.\d+(:\d+)?$/i.test(text.split("/")[0]))) return null;
  const candidate = hasScheme ? text : `https://${text}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.hostname.includes(".") || parsed.hostname === "localhost" ? candidate : null;
  } catch {
    return null;
  }
}

/** Solo los campos que cambiaron: así editar una nota no reescribe una contraseña que no se pudo leer. */
export function changedFields<T extends Record<string, string>>(before: T, after: T): Partial<T> {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => before[key] !== value)) as Partial<T>;
}

/** ¿Se perdería más de lo que decía la ventana de borrado? Sin recuento, se da por visto cero. */
export function losesMoreThanSeen(seen: { entries: string | null; payments: string | null }, now: { entries: number; payments: number }): boolean {
  return now.entries > (Number(seen.entries) || 0) || now.payments > (Number(seen.payments) || 0);
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Avisa a la barra lateral de que cambió algo (clientes o número de accesos). */
export const VAULT_CHANGED = "noxy:vault-changed";
export function announceVaultChange() {
  window.dispatchEvent(new Event(VAULT_CHANGED));
}

/** Texto para la persona cuando una petición falla. `status` 0: no hubo respuesta. */
export function vaultErrorText(action: string, status: number, serverMessage?: unknown): string {
  if (status === 0) return `No se pudo ${action}: no hay conexión. Inténtalo de nuevo.`;
  if (status === 401) return `No se pudo ${action}: tu sesión terminó. Vuelve a entrar.`;
  if (status === 403) return `No se pudo ${action}: no tienes permiso.`;
  if ((status === 400 || status === 404 || status === 409) && typeof serverMessage === "string" && serverMessage) return serverMessage;
  return `No se pudo ${action}. Inténtalo de nuevo en un momento.`;
}

export type VaultResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; data?: unknown };

/** Petición que nunca lanza: devuelve los datos o el texto del fallo. `action` completa «No se pudo …». */
export async function vaultRequest<T>(action: string, url: string, method = "GET", body?: unknown): Promise<VaultResult<T>> {
  try {
    const res = await fetch(url, body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (res.ok && data !== null) return { ok: true, data: data as T };
    const status = res.ok ? 500 : res.status;
    return { ok: false, status, error: vaultErrorText(action, status, (data as { error?: unknown } | null)?.error), data };
  } catch {
    return { ok: false, status: 0, error: vaultErrorText(action, 0) };
  }
}
