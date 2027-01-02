// Pestañas y agrupación por día de la lista de citas. Funciones puras: la página solo las dibuja.

import { addDays, formatDateLabel } from "../components/ui/date-time-math.ts";
import { utcToZonedParts } from "./manual-appointment.ts";

export type AppointmentTab = "upcoming" | "past" | "cancelled" | "all";

type Timed = { id: string; status: string; startTime: string; endTime: string };

/** Próximas = confirmadas que aún no terminan; Anteriores = terminadas, completadas o con «No asistió» (nunca canceladas). */
/** Citas que ya pasaron y siguen «confirmadas»: nadie registró si se hicieron. */
export const needsResult = (row: { status: string; endTime: string }, now = new Date()) => row.status === "CONFIRMED" && new Date(row.endTime) < now;

/**
 * Estado que le toca a una cita al moverla: si ya tenía resultado («No asistió» o completada) y pasa a otro horario
 * que aún no termina, vuelve a «Confirmada» y sale en Próximas. `null` = el estado no cambia. Una cancelada no se
 * reactiva sola: para eso está «Reactivar cita».
 */
export function statusAfterReschedule(current: { status: string; startTime: Date }, next: { startTime: Date; endTime: Date }, now = new Date()): "CONFIRMED" | null {
  const hadResult = current.status === "NO_SHOW" || current.status === "COMPLETED";
  const moved = next.startTime.getTime() !== current.startTime.getTime();
  return hadResult && moved && next.endTime > now ? "CONFIRMED" : null;
}

export function filterAppointments<T extends Timed>(rows: T[], tab: AppointmentTab, now = new Date()): T[] {
  const over = (row: T) => new Date(row.endTime) < now;
  const sorted = (list: T[], direction: 1 | -1) => [...list].sort((a, b) => direction * (new Date(a.startTime).getTime() - new Date(b.startTime).getTime()));
  switch (tab) {
    case "upcoming":
      return sorted(rows.filter((row) => row.status === "CONFIRMED" && !over(row)), 1);
    case "past":
      return sorted(rows.filter((row) => row.status !== "CANCELLED" && (row.status === "COMPLETED" || row.status === "NO_SHOW" || over(row))), -1);
    case "cancelled":
      return sorted(rows.filter((row) => row.status === "CANCELLED"), -1);
    default:
      return sorted(rows, -1);
  }
}

export function appointmentTabCounts<T extends Timed>(rows: T[], now = new Date()): Record<AppointmentTab, number> {
  return {
    upcoming: filterAppointments(rows, "upcoming", now).length,
    past: filterAppointments(rows, "past", now).length,
    cancelled: filterAppointments(rows, "cancelled", now).length,
    all: rows.length,
  };
}

export type DayGroup<T> = { key: string; label: string; items: T[] };

/** «Hoy», «Mañana», «Ayer» o «vie, 20 nov» (con año si no es el actual), según el día local de la organización. */
export function dayLabel(day: string, today: string): string {
  if (day === today) return "Hoy";
  if (day === addDays(today, 1)) return "Mañana";
  if (day === addDays(today, -1)) return "Ayer";
  const label = formatDateLabel(day);
  return day.slice(0, 4) === today.slice(0, 4) ? label.replace(/ \d{4}$/, "") : label;
}

export function groupAppointmentsByDay<T extends Timed>(rows: T[], timeZone: string, now = new Date(), order: "asc" | "desc" = "asc"): DayGroup<T>[] {
  const today = utcToZonedParts(now, timeZone).date;
  const labelFor = (day: string) => dayLabel(day, today);
  const groups = new Map<string, DayGroup<T>>();
  for (const row of rows) {
    const key = utcToZonedParts(new Date(row.startTime), timeZone).date;
    const group = groups.get(key) ?? { key, label: labelFor(key), items: [] };
    group.items.push(row);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => (order === "asc" ? a.key.localeCompare(b.key) : b.key.localeCompare(a.key)));
}

/** Texto para buscar: persona, título, tipo y correo, sin mayúsculas ni acentos. */
const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function searchAppointments<T extends { guestName?: string | null; guestEmail?: string | null; title?: string | null; appointmentType?: { name?: string | null } | null }>(rows: T[], query: string): T[] {
  const needle = fold(query.trim());
  if (!needle) return rows;
  return rows.filter((row) => fold([row.guestName, row.title, row.guestEmail, row.appointmentType?.name].filter(Boolean).join(" ")).includes(needle));
}

/** Resumen del día para el subtítulo: cuántas citas quedan hoy y cuál es la siguiente (hora local de `timeZone`). */
export function todaySummary<T extends Timed & { guestName?: string | null; title?: string | null }>(rows: T[], timeZone: string, now = new Date()): { today: number; next: { startTime: string; who: string; day: string } | null } {
  const upcoming = filterAppointments(rows, "upcoming", now);
  const today = utcToZonedParts(now, timeZone).date;
  const todays = upcoming.filter((row) => utcToZonedParts(new Date(row.startTime), timeZone).date === today);
  const first = upcoming[0];
  const who = first ? (first.guestName?.trim() || first.title?.trim() || "") : "";
  return { today: todays.length, next: first ? { startTime: first.startTime, who, day: dayLabel(utcToZonedParts(new Date(first.startTime), timeZone).date, today) } : null };
}

export type StatusAction = { key: "complete" | "no_show" | "cancel" | "reopen"; label: string; status: string; done: string; tone?: "danger" };

/**
 * Acciones de estado que tiene una cita, en orden y con las mismas palabras en la lista y en el detalle.
 * Una cita que ya pasó sin resultado ofrece «Se hizo» y «No asistió»; «Cancelar cita» va al final y en rojo.
 */
export function statusActionsFor(appt: { status: string; endTime: string }, now = new Date()): StatusAction[] {
  const cancel: StatusAction = { key: "cancel", label: "Cancelar cita", status: "CANCELLED", done: "Cita cancelada y horario liberado.", tone: "danger" };
  if (appt.status === "CONFIRMED") {
    return needsResult(appt, now)
      ? [
          { key: "complete", label: "Se hizo", status: "COMPLETED", done: "Cita completada." },
          { key: "no_show", label: "No asistió", status: "NO_SHOW", done: "Marcada como «No asistió»." },
          cancel,
        ]
      : [{ key: "complete", label: "Marcar como completada", status: "COMPLETED", done: "Cita completada." }, cancel];
  }
  return [
    { key: "reopen", label: appt.status === "CANCELLED" ? "Reactivar cita" : "Reabrir cita", status: "CONFIRMED", done: appt.status === "CANCELLED" ? "Cita reactivada." : "Cita reabierta." },
  ];
}
