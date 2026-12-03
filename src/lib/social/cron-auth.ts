import { createHash, timingSafeEqual } from "node:crypto";

export type CronAuth = "ok" | "unauthorized" | "misconfigured";

/**
 * Autoriza la llamada del cron externo. Sin `CRON_SECRET` configurado NUNCA queda abierto (a diferencia de
 * otros crons del proyecto): responde «misconfigured». Compara resúmenes en tiempo constante.
 */
export function checkCronAuth(header: string | null, secret: string | undefined): CronAuth {
  const s = secret?.trim();
  if (!s) return "misconfigured";
  const m = /^Bearer (\S+)$/.exec(header ?? "");
  if (!m) return "unauthorized";
  const a = createHash("sha256").update(m[1]).digest();
  const b = createHash("sha256").update(s).digest();
  return timingSafeEqual(a, b) ? "ok" : "unauthorized";
}
