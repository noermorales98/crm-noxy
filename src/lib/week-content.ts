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
