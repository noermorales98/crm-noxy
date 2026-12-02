// Cookie del nonce del flujo OAuth: se fija al iniciar y se borra siempre al volver (un solo uso).
export const NONCE_COOKIE = "noxy_social_nonce";
export const NONCE_COOKIE_PATH = "/api/social/callback/meta";
const BASE = { httpOnly: true, secure: true, sameSite: "lax" as const, path: NONCE_COOKIE_PATH };

export const setNonceOptions = () => ({ ...BASE, maxAge: 600 });
export const clearNonceOptions = () => ({ ...BASE, maxAge: 0 });

/** Lee el nonce del encabezado Cookie; devuelve "" si falta o está mal codificado (nunca lanza). */
export function readNonce(cookieHeader: string | null): string {
  const hit = (cookieHeader ?? "").split(";").map((c) => c.trim()).find((c) => c.startsWith(`${NONCE_COOKIE}=`));
  if (!hit) return "";
  try {
    return decodeURIComponent(hit.slice(NONCE_COOKIE.length + 1));
  } catch {
    return "";
  }
}
