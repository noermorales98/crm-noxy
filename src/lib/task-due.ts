/**
 * Fechas de tareas. El formulario guarda la fecha sin hora como medianoche UTC exacta
 * (`new Date("YYYY-MM-DD")`): esas tareas son un día de calendario, no un instante, y no
 * deben moverse con la zona horaria (en Cancún, UTC−5, caerían en el día anterior).
 */

/** Fecha guardada solo con día: medianoche UTC exacta. */
export function isDateOnly(date: Date): boolean {
  return (
    date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0
  );
}

function dayKeyIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Día "YYYY-MM-DD" de una tarea: el de calendario si es solo fecha; si tiene hora, el de la zona. */
export function taskDayKey(date: Date, timeZone: string): string {
  return isDateOnly(date) ? date.toISOString().slice(0, 10) : dayKeyIn(date, timeZone);
}

/**
 * Chip de vencimiento: «18 dic.» y si está vencida. Solo fecha → vencida desde el día siguiente;
 * con hora → vencida desde ese instante.
 */
export function taskDueChip(due: Date, now: Date, timeZone: string): { label: string; overdue: boolean } {
  const dateOnly = isDateOnly(due);
  const label = due.toLocaleDateString("es-MX", { day: "2-digit", month: "short", timeZone: dateOnly ? "UTC" : timeZone });
  const overdue = dateOnly ? taskDayKey(due, timeZone) < dayKeyIn(now, timeZone) : due.getTime() < now.getTime();
  return { label, overdue };
}
