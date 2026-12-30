// Fechas que lee la IA, siempre en la zona de la organización: el servidor corre en UTC y sin `timeZone`
// una cita de las 8 p. m. en Cancún se le contaba como la 1 a. m. del día siguiente.
import { monthKeyInZone, monthStartUtc } from "./month-close.ts";
import { notifyTimeZone } from "./notify-time.ts";
import { isDateOnly, taskDueChip } from "./task-due.ts";
import { dayBounds, startOfDayKey } from "./today-data.ts";

const DAY_MS = 86_400_000;
const DAY = { weekday: "short", year: "numeric", month: "short", day: "numeric" } as const;

export function aiDates(zone: string | null | undefined, now = new Date()) {
  const timeZone = notifyTimeZone(zone);
  const bounds = dayBounds(now, timeZone);
  const utcTomorrow = new Date(bounds.utcToday.getTime() + DAY_MS);
  const sunday = new Date(bounds.utcToday.getTime() - bounds.utcToday.getUTCDay() * DAY_MS);

  return {
    timeZone,
    /** Medianoche UTC del día de hoy: para campos que guardan solo un día (piezas, cobros). */
    utcToday: bounds.utcToday,
    startOfWeek: startOfDayKey(sunday.toISOString().slice(0, 10), timeZone),
    startOfMonth: monthStartUtc(monthKeyInZone(now, timeZone), timeZone),

    /** Fecha y hora de un instante (citas). Nunca lo trata como «solo fecha»: las 7 p. m. de Cancún son medianoche UTC. */
    dateTime: (d: Date) => d.toLocaleString("es-MX", { ...DAY, hour: "2-digit", minute: "2-digit", timeZone }),
    /** Día de un instante (creado, editado, ganado). */
    instantDay: (d: Date) => d.toLocaleDateString("es-MX", { ...DAY, timeZone }),
    /** Día de un vencimiento o seguimiento: si es solo fecha no se mueve; si tiene hora, el de la zona. */
    dueDay: (d: Date) => d.toLocaleDateString("es-MX", { ...DAY, timeZone: isDateOnly(d) ? "UTC" : timeZone }),
    /** Día de un campo que siempre es de calendario (piezas de contenido, cobros). */
    calendarDay: (d: Date) => d.toLocaleDateString("es-MX", { ...DAY, timeZone: "UTC" }),

    isOverdue: (d: Date) => taskDueChip(d, now, timeZone).overdue,

    /** Filtros de Prisma sobre `dueDate`: las de solo fecha se guardan a medianoche UTC y se tratan por día. */
    dueToday: { OR: [{ dueDate: bounds.utcToday }, { dueDate: { gte: bounds.startOfDay, lt: bounds.startOfNextDay, not: utcTomorrow } }] },
    dueBeforeToday: { dueDate: { lt: bounds.startOfDay, not: bounds.utcToday } },
    dueOverdue: { dueDate: { lt: now, notIn: [bounds.utcToday, utcTomorrow] } },
  };
}

type UpcomingAppointment = {
  id: string;
  title: string | null;
  startTime: Date;
  status: string;
  guestName: string | null;
  appointmentType: { name: string } | null;
  contact: { firstName: string; lastName: string | null } | null;
};

/** Línea de una cita: con su título propio y, si no hay contacto vinculado, el nombre de quien reservó. */
export function appointmentLine(a: UpcomingAppointment, dateTime: (d: Date) => string): string {
  const name = a.title?.trim() || a.appointmentType?.name || "Cita";
  const who = a.contact ? `${a.contact.firstName} ${a.contact.lastName ?? ""}`.trim() : a.guestName?.trim() || "sin contacto";
  return `  - [id:${a.id}] ${dateTime(a.startTime)} | ${name} | ${who} | ${a.status}`;
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;

/** Datos de la pantalla abierta en JSON, con sus fechas ISO (UTC) ya escritas en la zona de la organización. */
export function localizedJson(data: Record<string, unknown>, dates: ReturnType<typeof aiDates>): string {
  return JSON.stringify(
    data,
    (_key, value) => {
      if (typeof value !== "string" || !ISO_INSTANT.test(value)) return value;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return value;
      return isDateOnly(date) ? dates.dueDay(date) : dates.dateTime(date);
    },
    2,
  );
}
