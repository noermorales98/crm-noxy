import { hoursError, weekErrors, type WeekSlot } from "./booking-hours.ts";
import { isTimezone } from "./timezones.ts";

type Schedule = { name?: string; timezone?: string; slots?: (WeekSlot & { isAvailable: true })[] };

/** Un horario que llega. Al editar solo cambia lo que viene: sin `slots`, sus horas se quedan como están. */
export function parseSchedule(body: unknown, partial: boolean): { ok: true; value: Schedule } | { ok: false; error: string; days?: Record<number, string> } {
  if (!body || typeof body !== "object") return { ok: false, error: "No llegaron los datos." };
  const { name, timezone, slots } = body as Record<string, unknown>;
  const value: Schedule = {};
  if (!partial || name !== undefined) {
    if (typeof name !== "string" || !name.trim()) return { ok: false, error: "Escribe un nombre para el horario." };
    value.name = name.trim().slice(0, 120);
  }
  if (!partial || timezone !== undefined) {
    if (!isTimezone(timezone)) return { ok: false, error: "Elige una zona horaria." };
    value.timezone = timezone;
  }
  if (slots !== undefined) {
    if (!Array.isArray(slots) || slots.length > 50) return { ok: false, error: "Las horas no llegaron bien. Vuelve a intentarlo." };
    const open = slots.filter((slot) => slot && typeof slot === "object" && slot.isAvailable !== false) as WeekSlot[];
    if (open.some((slot) => !Number.isInteger(slot.dayOfWeek) || slot.dayOfWeek < 0 || slot.dayOfWeek > 6)) return { ok: false, error: "Las horas no llegaron bien. Vuelve a intentarlo." };
    const wrong = open.map(hoursError).find(Boolean);
    const days = weekErrors(open.map((slot) => ({ ...slot, startTime: String(slot.startTime ?? ""), endTime: String(slot.endTime ?? "") })));
    if (wrong || Object.keys(days).length > 0) return { ok: false, error: wrong ?? "Dos tramos del mismo día se empalman.", days };
    value.slots = open.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime, isAvailable: true }));
  }
  return { ok: true, value };
}
