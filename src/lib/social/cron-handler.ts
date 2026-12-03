// @ts-expect-error Node runner requires an explicit extension.
import { checkCronAuth } from "./cron-auth.ts";

export type CronResult = { status: number; body: Record<string, unknown> };

/** Lógica de la ruta del cron, aparte para poder probarla: autoriza ANTES de ejecutar nada. */
export async function handleCron(i: { authorization: string | null; secret: string | undefined; run: () => Promise<Record<string, unknown>> }): Promise<CronResult> {
  const auth = checkCronAuth(i.authorization, i.secret);
  if (auth === "misconfigured") return { status: 503, body: { error: "Cron no configurado" } };
  if (auth === "unauthorized") return { status: 401, body: { error: "Unauthorized" } };
  try {
    return { status: 200, body: await i.run() };
  } catch {
    return { status: 500, body: { error: "No se pudo procesar" } };
  }
}
