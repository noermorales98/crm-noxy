/** Ayudas puras del detalle de una cita: fechas de las sugerencias, enlace para unirse y destino de lo aceptado. */

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «2026-12-31» → «31 dic 2026» (sin año si es el de `today`), y si ya pasó respecto a `today` (ambas en YYYY-MM-DD). */
export function formatDueDate(iso: string, today: string): { label: string; overdue: boolean } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return null;
  // Rechaza días imposibles (31 feb): la fecha debe existir tal cual.
  const check = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (check.getMonth() !== Number(m[2]) - 1 || check.getDate() !== Number(m[3])) return null;
  const sameYear = today.slice(0, 4) === m[1];
  return { label: `${Number(m[3])} ${month}${sameYear ? "" : ` ${m[1]}`}`, overdue: iso < today };
}

/** Fecha local de hoy en YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** El lugar de la cita es un enlace de videollamada (http/https): se puede abrir para unirse. Nada de `javascript:`. */
export function meetingLink(location: string | null | undefined): string | null {
  const value = location?.trim();
  if (!value || !/^https?:\/\/\S+$/i.test(value)) return null;
  return value;
}

/** Dominio de un enlace de reunión, para que se vea a dónde lleva antes de pulsarlo. */
export function linkHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** A dónde lleva lo que creó una sugerencia aceptada. */
export function resultHref(resultType: string | null | undefined, resultId: string | null | undefined): string | null {
  if (!resultId) return null;
  if (resultType === "Task") return `/tasks?task=${encodeURIComponent(resultId)}`;
  if (resultType === "Appointment") return `/appointments/${encodeURIComponent(resultId)}`;
  if (resultType === "Contact") return `/contacts/${encodeURIComponent(resultId)}`;
  return null;
}

export type SuggestionKind = "TASK" | "APPOINTMENT" | "CONTACT" | "SUGGESTION";
const KIND_ORDER: SuggestionKind[] = ["TASK", "APPOINTMENT", "CONTACT", "SUGGESTION"];

/** Agrupa por tipo en un orden fijo (tareas primero), conservando el orden de llegada dentro de cada grupo. */
export function groupByKind<T extends { type: SuggestionKind }>(items: T[]): { type: SuggestionKind; items: T[] }[] {
  return KIND_ORDER.map((type) => ({ type, items: items.filter((s) => s.type === type) })).filter((g) => g.items.length > 0);
}
