// @ts-expect-error Node runner requires an explicit extension.
import { checkCronAuth } from "./cron-auth.ts";

export type CronResult = { status: number; body: Record<string, unknown> };

/** Lógica de la ruta del cron, aparte para poder probarla: autoriza ANTES de ejecutar nada. */
export async function handleCron(i: { authorization: string | null; secret: string | undefined; run: () => Promise<Record<string, unknown>>; onError?: (e: unknown) => void }): Promise<CronResult> {
  const auth = checkCronAuth(i.authorization, i.secret);
  if (auth === "misconfigured") return { status: 503, body: { error: "Cron no configurado" } };
  if (auth === "unauthorized") return { status: 401, body: { error: "Unauthorized" } };
  try {
    return { status: 200, body: await i.run() };
  } catch (e) {
    // Falta configuración: solo si el error trae nombres de variables válidos (nunca valores). Se dice qué falta.
    const missing = (e as { missing?: unknown } | null)?.missing;
    if (Array.isArray(missing) && missing.length > 0 && missing.every((m) => typeof m === "string" && /^[A-Z0-9_]{2,60}$/.test(m))) {
      return { status: 503, body: { error: "Falta configurar el servidor", code: "config", missing } };
    }
    (i.onError ?? ((err) => console.error("[social-cron]", err instanceof Error ? err.message : "error")))(e);
    return { status: 500, body: { error: "No se pudo procesar" } };
  }
}
