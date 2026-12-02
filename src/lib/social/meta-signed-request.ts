import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Valida el `signed_request` que Meta envía a los callbacks de desautorización y eliminación de datos:
 * `<firma base64url>.<carga base64url>`, firma = HMAC-SHA256(carga, secreto de la app).
 * Devuelve `{ user_id }` o `null` ante cualquier irregularidad. Nunca lanza.
 */
export function parseSignedRequest(raw: string, appSecret: string): { user_id: string } | null {
  try {
    if (!appSecret || typeof raw !== "string") return null;
    const parts = raw.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [sig, payload] = parts;
    const given = Buffer.from(sig, "base64url");
    const expected = createHmac("sha256", appSecret).update(payload).digest();
    if (given.toString("base64url") !== sig || given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    if (data.algorithm !== "HMAC-SHA256") return null;
    if (typeof data.user_id !== "string" || !data.user_id) return null;
    return { user_id: data.user_id };
  } catch {
    return null;
  }
}
