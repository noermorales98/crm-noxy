// Cuándo se puede reservar: horario semanal, días extra, bloqueos y citas. Funciones puras; las usan la pantalla,
// los calendarios públicos y el servidor al reservar, para que todos digan lo mismo.
import { addDays, isIsoDate } from "../components/ui/date-time-math.ts";
import { utcToZonedParts, zonedDateTimeToUtc } from "./manual-appointment.ts";

export type Hours = { startTime: string; endTime: string };
export type WeekSlot = Hours & { dayOfWeek: number; isAvailable?: boolean };
type Range = { start: Date; end: Date };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export const isTime = (value: unknown): value is string => typeof value === "string" && TIME.test(value);
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Qué está mal en unas horas, o `null`. */
export function hoursError(hours: { startTime: unknown; endTime: unknown }): string | null {
  if (!isTime(hours.startTime) || !isTime(hours.endTime)) return "Escribe la hora de inicio y la de fin.";
  return hours.startTime < hours.endTime ? null : "La hora de fin tiene que ser después de la de inicio.";
}

/** Errores del horario semanal por día (0 = domingo). Vacío si todo está bien. */
export function weekErrors(slots: WeekSlot[]): Record<number, string> {
  const errors: Record<number, string> = {};
  for (const day of WEEK) {
    const own = slots.filter((slot) => slot.dayOfWeek === day);
    const wrong = own.map(hoursError).find(Boolean);
    if (wrong) errors[day] = wrong;
    else {
      const sorted = [...own].sort((a, b) => a.startTime.localeCompare(b.startTime));
      if (sorted.some((slot, index) => index > 0 && slot.startTime < sorted[index - 1].endTime)) errors[day] = "Dos tramos de este día se empalman.";
    }
  }
  return errors;
}

/** Une los tramos que se tocan o se empalman: un día extra que alarga la tarde no repite huecos. */
export function mergeHours(list: Hours[]): Hours[] {
  const merged: Hours[] = [];
  for (const hours of [...list].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    const last = merged[merged.length - 1];
    if (last && hours.startTime <= last.endTime) {
      if (hours.endTime > last.endTime) last.endTime = hours.endTime;
    } else merged.push({ startTime: hours.startTime, endTime: hours.endTime });
  }
  return merged;
}

/** Tramos abiertos de una fecha «YYYY-MM-DD»: los de su día de la semana más los días extra de esa fecha. */
export function hoursOn(date: string, slots: WeekSlot[], extras: (Hours & { date: string | Date })[]): Hours[] {
  const day = weekdayOf(date);
  const weekly = slots.filter((slot) => slot.dayOfWeek === day && slot.isAvailable !== false);
  const extra = extras.filter((item) => extraDay(item.date) === date);
  return mergeHours([...weekly, ...extra].filter((hours) => !hoursError(hours)));
}

/** Un día extra se guarda como medianoche UTC de su fecha. */
export const extraDay = (date: string | Date) => (typeof date === "string" ? date : date.toISOString()).slice(0, 10);

type SlotInput = {
  date: string;
  timezone: string;
  hours: Hours[];
  /** Minutos. */
  duration: number;
  buffer: number;
  appointments: Range[];
  blocked: Range[];
  now: Date;
};

/** Inicios que se pueden reservar ese día. El descanso se respeta antes y después de cada cita. */
export function openStarts({ date, timezone, hours, duration, buffer, appointments, blocked, now }: SlotInput): Date[] {
  const length = duration * 60_000;
  const rest = Math.max(0, buffer) * 60_000;
  // Sin duración válida el avance sería cero y el cálculo no terminaría.
  if (!(length > 0)) return [];
  const starts: Date[] = [];
  for (const window of hours) {
    const from = zonedDateTimeToUtc(date, window.startTime, timezone)?.getTime();
    const to = zonedDateTimeToUtc(date, window.endTime, timezone)?.getTime();
    if (from === undefined || to === undefined) continue;
    for (let at = from; at + length <= to; at += length + rest) {
      if (at <= now.getTime()) continue;
      const taken = appointments.some((item) => at < item.end.getTime() + rest && at + length + rest > item.start.getTime());
      const closed = blocked.some((item) => at < item.end.getTime() && at + length > item.start.getTime());
      if (!taken && !closed) starts.push(new Date(at));
    }
  }
  return starts;
}

/** ¿El calendario público deja elegir ese día? `date` es el día que ve el invitado. */
export function isDayOpen(
  type: { maxAdvanceDays?: number | null; schedule?: { slots?: WeekSlot[] } | null; extraDates?: string[] } | null | undefined,
  date: Date,
  now = new Date(),
): boolean {
  if (!type?.schedule?.slots) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const last = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (type.maxAdvanceDays || 30));
  if (date < today || date > last) return false;
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return type.schedule.slots.some((slot) => slot.dayOfWeek === date.getDay() && slot.isAvailable !== false) || Boolean(type.extraDates?.includes(iso));
}

export type DayState = "open" | "closed" | "blocked" | "partial" | "extra";

/** Cómo queda un día al sumar horario, días extra y bloqueos. `partial`: abierto, con un rato bloqueado. */
export function dayState(
  date: string,
  slots: WeekSlot[],
  timezone: string,
  extras: (Hours & { date: string })[],
  blocked: { start: string; end: string }[],
): { state: DayState; hours: Hours[] } {
  const hours = hoursOn(date, slots, extras);
  if (hours.length === 0) return { state: "closed", hours };
  const windows = hours.flatMap((item) => {
    const start = zonedDateTimeToUtc(date, item.startTime, timezone);
    const end = zonedDateTimeToUtc(date, item.endTime, timezone);
    return start && end ? [{ start, end }] : [];
  });
  const cuts = blocked.map((item) => ({ start: new Date(item.start), end: new Date(item.end) })).sort((a, b) => a.start.getTime() - b.start.getTime());
  // Un bloqueo de todo el día termina a las 23:59:59; el minuto que falta no deja el día abierto.
  // Dos bloqueos seguidos cuentan como uno.
  const covered = (window: { start: Date; end: Date }) =>
    cuts.reduce((until, cut) => (cut.start.getTime() <= until ? Math.max(until, cut.end.getTime() + 60_000) : until), window.start.getTime()) >= window.end.getTime();
  if (windows.length > 0 && windows.every(covered)) return { state: "blocked", hours };
  if (windows.some((window) => cuts.some((cut) => cut.start < window.end && cut.end > window.start))) return { state: "partial", hours };
  return { state: extras.some((item) => extraDay(item.date) === date) ? "extra" : "open", hours };
}

export type BlockedDraft = { title: string; from: string; to: string; allDay: boolean; startTime: string; endTime: string };

/** Un bloqueo guardado, leído como lo escribiría una persona en la zona de la marca. */
export function readBlocked(row: { title?: string | null; start: string | Date; end: string | Date }, timezone: string): BlockedDraft {
  const start = utcToZonedParts(new Date(row.start), timezone);
  const end = utcToZonedParts(new Date(row.end), timezone);
  const allDay = start.time === "00:00" && end.time === "23:59";
  return { title: row.title ?? "", from: start.date, to: end.date, allDay, startTime: allDay ? "09:00" : start.time, endTime: allDay ? "18:00" : end.time };
}

/** Lo que se guarda de un bloqueo: un solo registro, aunque sean varios días. */
export function parseBlocked(body: Record<string, unknown>, timezone: string, today: string): { ok: true; value: { title: string; start: Date; end: Date } } | { ok: false; error: string } {
  const from = typeof body.from === "string" ? body.from : "";
  const to = typeof body.to === "string" && body.to ? body.to : from;
  if (!isIsoDate(from) || !isIsoDate(to)) return { ok: false, error: "Elige el día." };
  if (to < from) return { ok: false, error: "El último día tiene que ser igual o posterior al primero." };
  if (to < today) return { ok: false, error: "Ese día ya pasó." };
  if (to > addDays(from, 366)) return { ok: false, error: "Como máximo, un año por bloqueo." };
  const allDay = body.allDay === true;
  if (!allDay) {
    if (!isTime(body.startTime) || !isTime(body.endTime)) return { ok: false, error: "Escribe la hora de inicio y la de fin." };
  }
  // Por horas y en varios días (un bloqueo leído en otra zona) la hora de fin puede ser menor que la de inicio.
  if (!allDay && to === from) {
    const wrong = hoursError({ startTime: body.startTime, endTime: body.endTime });
    if (wrong) return { ok: false, error: wrong };
  }
  const start = zonedDateTimeToUtc(from, allDay ? "00:00" : String(body.startTime), timezone);
  const end = zonedDateTimeToUtc(to, allDay ? "23:59" : String(body.endTime), timezone);
  if (!start || !end) return { ok: false, error: "Esa fecha no existe." };
  return { ok: true, value: { title: cleanTitle(body.title) || "Ocupado", start, end: allDay ? new Date(end.getTime() + 59_000) : end } };
}

/** Lo que se guarda de un día extra. */
export function parseExtra(body: Record<string, unknown>, today: string): { ok: true; value: { title: string; date: Date } & Hours } | { ok: false; error: string } {
  const date = typeof body.date === "string" ? body.date : "";
  if (!isIsoDate(date)) return { ok: false, error: "Elige el día." };
  if (date < today) return { ok: false, error: "Ese día ya pasó." };
  const wrong = hoursError({ startTime: body.startTime, endTime: body.endTime });
  if (wrong) return { ok: false, error: wrong };
  return { ok: true, value: { title: cleanTitle(body.title) || "Día extra", date: new Date(`${date}T00:00:00.000Z`), startTime: String(body.startTime), endTime: String(body.endTime) } };
}

const cleanTitle = (title: unknown) => (typeof title === "string" ? title.trim().slice(0, 120) : "");
