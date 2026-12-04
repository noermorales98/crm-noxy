// Cookie con el acceso (cifrado) que vive entre el regreso de Meta y la elección de cuentas. Solo la leen las rutas de «elegir».
export const PICK_COOKIE = "noxy_social_pick";
export const PICK_COOKIE_PATH = "/api/social/connect/meta";
const BASE = { httpOnly: true, secure: true, sameSite: "lax" as const, path: PICK_COOKIE_PATH };

export const setPickOptions = () => ({ ...BASE, maxAge: 900 });
export const clearPickOptions = () => ({ ...BASE, maxAge: 0 });

/** Lee el valor del encabezado Cookie; "" si falta o está mal codificado (nunca lanza). */
export function readPick(cookieHeader: string | null): string {
  const hit = (cookieHeader ?? "").split(";").map((c) => c.trim()).find((c) => c.startsWith(`${PICK_COOKIE}=`));
  if (!hit) return "";
  try {
    return decodeURIComponent(hit.slice(PICK_COOKIE.length + 1));
  } catch {
    return "";
  }
}
