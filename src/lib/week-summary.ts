import { DAY_NAMES, WEEK, type WeekSlot } from "./booking-hours.ts";

const SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** Tramos de un día, en orden. */
export const slotsOf = (slots: WeekSlot[], day: number) =>
  slots.filter((slot) => slot.dayOfWeek === day && slot.isAvailable !== false).sort((a, b) => a.startTime.localeCompare(b.startTime));

export const hoursText = (list: { startTime: string; endTime: string }[]) => list.map((item) => `${item.startTime} a ${item.endTime}`).join(" y ");

/** «Lun a vie 09:00 a 18:00 · sáb 10:00 a 14:00»: junta los días seguidos con las mismas horas. */
export function weekSummary(slots: WeekSlot[]): string {
  const groups: { days: number[]; text: string }[] = [];
  for (const [index, day] of WEEK.entries()) {
    const text = hoursText(slotsOf(slots, day));
    if (!text) continue;
    const last = groups[groups.length - 1];
    if (last && last.text === text && last.days[last.days.length - 1] === WEEK[index - 1]) last.days.push(day);
    else groups.push({ days: [day], text });
  }
  const line = groups
    .map(({ days, text }) => `${SHORT[days[0]]}${days.length > 1 ? `${days.length > 2 ? " a" : " y"} ${SHORT[days[days.length - 1]]}` : ""} ${text}`)
    .join(" · ");
  return line ? line[0].toUpperCase() + line.slice(1) : "Sin días abiertos";
}

export const dayName = (day: number) => DAY_NAMES[day];
export const dayShort = (day: number) => SHORT[day][0].toUpperCase() + SHORT[day].slice(1);
