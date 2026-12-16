/**
 * Fechas y horas en los avisos (WhatsApp, correo a la dueña, tareas, resumen diario).
 * Siempre en la zona de la organización: el servidor corre en UTC y el visitante puede estar en otra zona,
 * así que un `toLocaleString` sin `timeZone` o con la zona del visitante enseña otra hora.
 */
export const NOTIFY_FALLBACK_TZ = "America/Cancun";

export function notifyTimeZone(tz?: string | null): string {
  if (!tz) return NOTIFY_FALLBACK_TZ;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return NOTIFY_FALLBACK_TZ;
  }
}

type Style = "full" | "long" | "medium" | "short";

/** «miércoles, 16 de diciembre de 2026, 10:30» en la zona dada (o Cancún). */
export function formatNotifyDateTime(date: Date | string | number, tz?: string | null, dateStyle: Style = "full"): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return String(date);
  return d.toLocaleString("es-MX", { dateStyle, timeStyle: "short", timeZone: notifyTimeZone(tz) });
}

/** Fecha y hora cortas («16 dic, 10:30») en la zona dada (o Cancún). */
export function formatNotifyShort(date: Date, tz?: string | null): string {
  return date.toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: notifyTimeZone(tz) });
}
