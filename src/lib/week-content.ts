// Módulo puro (sin Prisma): fechas por zona horaria y ayudas de «Publicaciones de la semana».

/** Clave `YYYY-MM-DD` del día de `now` en la zona dada. */
export function zonedDateKey(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Medianoche UTC de una clave `YYYY-MM-DD` (así se guarda `ContentItem.date`). */
export function utcDayFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function shiftDateKey(key: string, days: number): string {
  const date = utcDayFromKey(key);
  date.setUTCDate(date.getUTCDate() + days);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Semana lunes a domingo del día de `now` en la zona: `start` = lunes, `end` = lunes siguiente (excluido), ambos a medianoche UTC. */
export function weekRange(now: Date, timeZone: string): { start: Date; end: Date } {
  const today = zonedDateKey(now, timeZone);
  const sinceMonday = (utcDayFromKey(today).getUTCDay() + 6) % 7;
  const monday = shiftDateKey(today, -sinceMonday);
  return { start: utcDayFromKey(monday), end: utcDayFromKey(shiftDateKey(monday, 7)) };
}

/** Agrupa por cliente conservando el orden de primera aparición (y el de las piezas dentro de cada grupo). */
export function groupByClient<T extends { clientId: string }>(items: T[]): { clientId: string; items: T[] }[] {
  const groups = new Map<string, { clientId: string; items: T[] }>();
  for (const item of items) {
    const group = groups.get(item.clientId);
    if (group) group.items.push(item);
    else groups.set(item.clientId, { clientId: item.clientId, items: [item] });
  }
  return [...groups.values()];
}

/** Sin permiso se devuelve el valor vacío, nunca el real. */
export function gateByPermission<T>(canSee: boolean, value: T, empty: T): T {
  return canSee ? value : empty;
}

/** Tope de piezas que se leen de una semana. */
export const WEEK_LIMIT = 100;

export type WeekItemRow = {
  id: string;
  title: string;
  date: Date;
  publishStatus: string;
  clientId: string;
  client: { name: string };
};
export type WeekContentResult = {
  clients: { clientId: string; name: string; items: { id: string; title: string; date: string; publishStatus: string }[] }[];
  /** Hoy en la zona de la organización (`YYYY-MM-DD`); sin permiso no viene. */
  today?: string;
};
export type WeekFindMany = (args: {
  where: { organizationId: string; date: { gte: Date; lt: Date } };
  orderBy: { date?: "asc"; time?: "asc" }[];
  take: number;
}) => Promise<WeekItemRow[]>;

/** Piezas de la semana agrupadas por cliente. La consulta se inyecta para poder probar el filtro, el tope y el permiso. */
export async function loadWeekContent(input: {
  access: { content: boolean };
  organizationId: string;
  now: Date;
  timeZone: string;
  findMany: WeekFindMany;
}): Promise<WeekContentResult> {
  if (!input.access.content) return { clients: [] };
  const { start, end } = weekRange(input.now, input.timeZone);
  const items = await input.findMany({
    where: { organizationId: input.organizationId, date: { gte: start, lt: end } },
    orderBy: [{ date: "asc" }, { time: "asc" }],
    take: WEEK_LIMIT,
  });
  return {
    today: zonedDateKey(input.now, input.timeZone),
    clients: groupByClient(items).map((group) => ({
      clientId: group.clientId,
      name: group.items[0].client.name,
      items: group.items.map((item) => ({
        id: item.id,
        title: item.title,
        date: item.date.toISOString(),
        publishStatus: item.publishStatus,
      })),
    })),
  };
}

export type WeekWorst = "overdue" | "pending" | "published" | "none";
export type ClientWeekSummary = { published: number; overdue: number; pending: number; worst: WeekWorst };

/** Estado de «publicada» en `ContentItem.publishStatus` (pendiente | en_edicion | editado | aprobado | subido). */
const PUBLISHED_STATUS = "subido";

/**
 * Resumen de la semana de un cliente. `todayKey` (`YYYY-MM-DD`) ya viene resuelto en la zona de la organización.
 * Atrasada = fecha anterior a hoy y no subida; pendiente = hoy o futura y no subida; publicada = subida.
 */
export function summarizeClientWeek(pieces: { date: string; publishStatus: string }[], todayKey: string): ClientWeekSummary {
  let published = 0;
  let overdue = 0;
  let pending = 0;
  for (const piece of pieces) {
    if (piece.publishStatus === PUBLISHED_STATUS) published += 1;
    else if (piece.date.slice(0, 10) < todayKey) overdue += 1;
    else pending += 1;
  }
  const worst: WeekWorst = overdue > 0 ? "overdue" : pending > 0 ? "pending" : published > 0 ? "published" : "none";
  return { published, overdue, pending, worst };
}

export type WeekDayCount = { key: string; label: string; isToday: boolean; published: number; pending: number; overdue: number };
const DAY_LETTERS = ["L", "M", "X", "J", "V", "S", "D"];
const DAY_NAMES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

/** Piezas de la semana de `todayKey` por día (lunes a domingo) y estado, con las mismas reglas que `summarizeClientWeek`. */
export function weekDayCounts(clients: WeekContentResult["clients"], todayKey: string): WeekDayCount[] {
  if (!todayKey) return [];
  const monday = shiftDateKey(todayKey, -((utcDayFromKey(todayKey).getUTCDay() + 6) % 7));
  const items = clients.flatMap((client) => client.items);
  // Al llegar al tope faltan los últimos días: sin gráfico es mejor que uno con días vacíos que no lo están.
  if (items.length >= WEEK_LIMIT) return [];
  return DAY_LETTERS.map((label, i) => {
    const key = shiftDateKey(monday, i);
    const { published, pending, overdue } = summarizeClientWeek(items.filter((item) => item.date.slice(0, 10) === key), todayKey);
    return { key, label, isToday: key === todayKey, published, pending, overdue };
  });
}

/** Frase para lector de pantalla: «Piezas por día: lunes 2 (1 publicada, 1 atrasada); …». */
export function weekDaysSummary(days: WeekDayCount[]): string {
  const parts = days.flatMap((d, i) => {
    const total = d.published + d.pending + d.overdue;
    if (total === 0) return [];
    return [`${DAY_NAMES[i]} ${total} (${weekSummaryParts({ ...d, worst: "none" }).map((p) => p.text).join(", ")})`];
  });
  return `Piezas por día: ${parts.join("; ")}`;
}

/** Texto del resumen en partes; solo lo atrasado va en tono de peligro. */
export function weekSummaryParts(summary: ClientWeekSummary): { text: string; tone: "muted" | "danger" }[] {
  const parts: { text: string; tone: "muted" | "danger" }[] = [];
  if (summary.published > 0) parts.push({ text: `${summary.published} ${summary.published === 1 ? "publicada" : "publicadas"}`, tone: "muted" });
  if (summary.pending > 0) parts.push({ text: `${summary.pending} ${summary.pending === 1 ? "pendiente" : "pendientes"}`, tone: "muted" });
  if (summary.overdue > 0) parts.push({ text: `${summary.overdue} ${summary.overdue === 1 ? "atrasada" : "atrasadas"}`, tone: "danger" });
  return parts;
}

/** Puerta de permiso de Contenido: sin permiso devuelve el vacío y no ejecuta la consulta. */
export async function loadIfContentAllowed<T>(access: { content: boolean }, empty: T, load: () => Promise<T>): Promise<T> {
  if (!access.content) return empty;
  return load();
}
