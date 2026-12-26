import { WEEK, type WeekSlot } from "@/src/lib/booking-hours";
import { cn } from "@/src/components/ui";
import { dayName, dayShort, hoursText, slotsOf } from "@/src/lib/week-summary";

/** La semana de un horario en una tira: siete columnas en vez de siete filas. */
export function WeekStrip({ slots }: { slots: WeekSlot[] }) {
  return (
    <ul className="grid grid-cols-7 gap-1">
      {WEEK.map((day) => {
        const hours = slotsOf(slots, day);
        const open = hours.length > 0;
        return (
          <li key={day} className={cn("flex min-w-0 flex-col items-center gap-0.5 rounded-control py-1.5 text-center text-xs", open ? "bg-success-soft text-text-primary" : "text-text-secondary")}>
            <span className="sr-only">{dayName(day)}: {open ? hoursText(hours) : "cerrado"}</span>
            <span aria-hidden="true" className="font-semibold">{dayShort(day)}</span>
            <span aria-hidden="true" className="flex flex-col gap-1 tabular-nums leading-4 xl:gap-0">
              {open
                ? hours.map((item) => (
                    <span key={item.startTime} className="flex flex-col xl:flex-row xl:gap-0.5">
                      <span>{item.startTime}</span>
                      <span className="max-xl:hidden">–</span>
                      <span>{item.endTime}</span>
                    </span>
                  ))
                : "—"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
