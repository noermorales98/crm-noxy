// Reglas del formulario de cita manual: hora propuesta, errores por campo y empalmes. Funciones puras.
import { addDays } from "../components/ui/date-time-math.ts";
import { DEFAULT_BLOCK_MINUTES, utcToZonedParts, zonedDateTimeToUtc } from "./manual-appointment.ts";

export type AppointmentForm = { typeId: string; title: string; date: string; time: string; duration: string; name: string; email: string; phone: string; notes: string };
export type AppointmentField = "title" | "date" | "time" | "duration" | "name" | "email";

/** Día y hora que propone una cita nueva: la siguiente media hora; fuera de 8:00 a 20:00, las 10:00 más próximas. */
export function nextSlot(now: Date, timeZone: string): { date: string; time: string } {
  const { date, time } = utcToZonedParts(now, timeZone);
  const [hour, minute] = time.split(":").map(Number);
  const slot = (Math.floor((hour * 60 + minute) / 30) + 1) * 30;
  if (slot < 8 * 60) return { date, time: "10:00" };
  if (slot >= 20 * 60) return { date: addDays(date, 1), time: "10:00" };
  return { date, time: `${String(Math.floor(slot / 60)).padStart(2, "0")}:${String(slot % 60).padStart(2, "0")}` };
}

/** Qué falta o está mal, por campo y en el orden en que se ven. Las mismas reglas que `buildManualAppointment`. */
export function appointmentErrors(form: AppointmentForm): Partial<Record<AppointmentField, string>> {
  const errors: Partial<Record<AppointmentField, string>> = {};
  if (!form.typeId && !form.title.trim()) errors.title = "Escribe un título para la cita.";
  if (!form.date) errors.date = "Elige la fecha.";
  if (!form.time) errors.time = "Elige la hora.";
  const minutes = Number(form.duration);
  if (form.duration.trim() && (!Number.isFinite(minutes) || minutes < 5 || minutes > 1440)) errors.duration = "Entre 5 y 1440 minutos.";
  if (form.typeId && !form.title.trim() && !form.name.trim()) errors.name = "Escribe con quién es, o ponle un título.";
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Revisa el correo: no está completo.";
  return errors;
}

/** Inicio y fin reales de lo escrito, o `null` si aún no hay fecha y hora válidas. */
export function formRange(form: AppointmentForm, typeMinutes: number | undefined, timeZone: string): { start: Date; end: Date } | null {
  const start = zonedDateTimeToUtc(form.date, form.time, timeZone);
  if (!start) return null;
  const minutes = Number(form.duration) || typeMinutes || DEFAULT_BLOCK_MINUTES;
  return { start, end: new Date(start.getTime() + minutes * 60_000) };
}

type Busy = { id: string; status: string; startTime: string; endTime: string };

/** Citas no canceladas que coinciden con ese horario. Terminar justo cuando empieza otra no es empalme. */
export function findClashes<T extends Busy>(rows: T[], range: { start: Date; end: Date }, exceptId?: string): T[] {
  return rows.filter((row) => row.id !== exceptId && row.status !== "CANCELLED" && new Date(row.startTime) < range.end && new Date(row.endTime) > range.start);
}
