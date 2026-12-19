/**
 * Quita de la lista los eventos cuyo id ya es otra cosa en Inicio (por ejemplo una pieza de contenido
 * sincronizada a Google Calendar). No muta la lista y conserva el orden.
 */
export function withoutKnownEvents<T extends { id: string }>(events: T[], knownIds: Iterable<string | null | undefined>): T[] {
  const known = new Set<string>();
  for (const id of knownIds) if (id) known.add(id);
  if (known.size === 0) return events;
  return events.filter((e) => !known.has(e.id));
}

export type TodayCalendarRow = { id: string; title: string; startTime: Date; endTime: Date; href: string };

/**
 * Eventos de Google Calendar que pertenecen a «Hoy»: empiezan hoy (en la zona de la organización) y no han terminado,
 * sin los ids que ya salen como otra cosa (piezas de contenido, citas del CRM sincronizadas con Google).
 * Los eventos de todo el día se excluyen: Google los manda como fecha sin hora y no hay instante fiable que comparar con el día de la organización.
 */
export function todayCalendarEvents(
  events: { id: string; summary: string; start: Date; end: Date; allDay?: boolean }[],
  knownIds: Iterable<string | null | undefined>,
  bounds: { startOfDay: Date; startOfNextDay: Date },
  now: Date,
): TodayCalendarRow[] {
  return withoutKnownEvents(events, knownIds)
    .filter((e) => !e.allDay && e.start >= bounds.startOfDay && e.start < bounds.startOfNextDay && e.end >= now)
    .map((e) => ({ id: e.id, title: e.summary, startTime: e.start, endTime: e.end, href: "/appointments" }));
}
