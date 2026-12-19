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
