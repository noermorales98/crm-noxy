import { prisma } from "@/src/lib/db";
import { busyAppointmentsWhere } from "@/src/lib/appointment-busy";
import { addDays } from "@/src/components/ui/date-time-math";
import { utcToZonedParts } from "@/src/lib/manual-appointment";
import { extraDay, hoursOn, openStarts, type WeekSlot } from "@/src/lib/booking-hours";

type BookableType = {
  organizationId: string;
  scheduleId: string;
  duration: number;
  bufferAfter: number;
  maxAdvanceDays: number;
  schedule: { timezone: string; slots: WeekSlot[] };
};

const DAY = 86_400_000;

/** Huecos libres de un tipo en una fecha del horario. Es la misma cuenta al enseñarlos y al reservar. */
export async function loadOpenStarts(type: BookableType, date: string, now = new Date()): Promise<Date[]> {
  const timezone = type.schedule.timezone || "America/Mexico_City";
  // Un día de margen: quien reserva puede ir un día por delante de la zona del horario.
  if (date > addDays(utcToZonedParts(now, timezone).date, (type.maxAdvanceDays || 30) + 1)) return [];
  const midnight = new Date(`${date}T00:00:00.000Z`);
  const extras = await prisma.extendedAvailability.findMany({
    where: { organizationId: type.organizationId, date: { gte: midnight, lt: new Date(midnight.getTime() + DAY) } },
    select: { date: true, startTime: true, endTime: true },
  });
  const hours = hoursOn(date, type.schedule.slots, extras);
  if (hours.length === 0) return [];
  // Dos días a cada lado cubren cualquier zona horaria y las citas largas que cruzan la medianoche.
  const near = { from: new Date(midnight.getTime() - 2 * DAY), to: new Date(midnight.getTime() + 3 * DAY) };
  const [appointments, blocked] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        ...busyAppointmentsWhere({ organizationId: type.organizationId, scheduleId: type.scheduleId }),
        status: { not: "CANCELLED" },
        startTime: { lt: near.to },
        endTime: { gt: near.from },
      },
      select: { startTime: true, endTime: true },
    }),
    prisma.blockedTime.findMany({ where: { organizationId: type.organizationId, start: { lt: near.to }, end: { gt: near.from } }, select: { start: true, end: true } }),
  ]);
  return openStarts({
    date,
    timezone,
    hours,
    duration: type.duration,
    buffer: type.bufferAfter,
    appointments: appointments.map((item) => ({ start: item.startTime, end: item.endTime })),
    blocked,
    now,
  });
}

/** ¿Sigue libre justo ese inicio? Se pregunta al reservar: la página pudo abrirse antes de un bloqueo o de otra cita. */
export async function isStartOpen(type: BookableType, start: Date): Promise<boolean> {
  if (Number.isNaN(start.getTime())) return false;
  const { date } = utcToZonedParts(start, type.schedule.timezone || "America/Mexico_City");
  return (await loadOpenStarts(type, date)).some((open) => open.getTime() === start.getTime());
}

/** Días extra que vienen, para que los calendarios públicos los dejen elegir. */
export async function upcomingExtraDates(organizationId: string): Promise<string[]> {
  const rows = await prisma.extendedAvailability.findMany({
    where: { organizationId, date: { gte: new Date(Date.now() - 2 * DAY) } },
    select: { date: true },
    orderBy: { date: "asc" },
    take: 400,
  });
  return [...new Set(rows.map((row) => extraDay(row.date)))];
}

/** Lo que un visitante necesita del horario; sin ids ni marca. */
export const publicSchedule = (schedule: { timezone: string; slots: WeekSlot[] }) => ({
  timezone: schedule.timezone,
  slots: schedule.slots.map(({ dayOfWeek, startTime, endTime, isAvailable }) => ({ dayOfWeek, startTime, endTime, isAvailable })),
});
