// Reintento automático con espera creciente (T102). Pura.
/** Intentos en total por destino (spec: «3 intentos»): el original más dos reintentos. */
export const MAX_AUTO_ATTEMPTS = 3;
/** Espera tras el 1.er y el 2.º fallo. Con 3 intentos en total no hay una tercera espera. */
export const RETRY_DELAYS_MS = [5 * 60_000, 30 * 60_000];
export type RetryDecision = { final: false; at: Date } | { final: true };

/**
 * Qué hacer tras un intento fallido. `attempts` cuenta los intentos ya hechos, incluido el que acaba de fallar.
 * Un resultado incierto nunca se reintenta solo (podría duplicar la publicación); lo no pasajero tampoco.
 */
export function nextRetry(i: { attempts: number; retriable: boolean; outcomeUnknown: boolean }, now: Date): RetryDecision {
  if (i.outcomeUnknown || !i.retriable) return { final: true };
  const done = Math.max(1, i.attempts);
  if (done >= MAX_AUTO_ATTEMPTS) return { final: true };
  return { final: false, at: new Date(now.getTime() + RETRY_DELAYS_MS[done - 1]) };
}

/** Cada cuánto se consulta a la red un video que procesa (el cron corre cada 5 min). */
export const CHECK_EVERY_MS = 5 * 60_000;
/** Un video que sigue procesando a los 30 min se da por fallado (decisión de la dueña, 2026-12-03). */
export const PROCESSING_TIMEOUT_MS = 30 * 60_000;
