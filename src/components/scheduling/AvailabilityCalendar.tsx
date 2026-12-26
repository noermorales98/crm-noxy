"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { cn, iconButtonClass } from "@/src/components/ui";
import { MONTHS_LONG, WEEKDAYS_FROM_MONDAY, addDays } from "@/src/components/ui/date-time-math";
import { dayState, weekdayOf, type DayState } from "@/src/lib/booking-hours";
import { dayName, hoursText } from "@/src/lib/week-summary";
import type { Schedule, SpecialDates } from "./types";

const WEEKS = 4;
const MAX_AHEAD = 12;

/** Color y, además, marca o texto distinto: el estado no depende solo del color. */
const LOOK: Record<DayState, string> = {
  open: "bg-success-soft text-text-primary font-semibold",
  extra: "bg-success-soft text-text-primary font-semibold ring-2 ring-inset ring-success",
  partial: "bg-success-soft text-text-primary font-semibold",
  blocked: "bg-danger-soft text-danger font-semibold line-through",
  closed: "text-text-secondary",
};
const LEGEND: Record<DayState, string> = { open: "Abierto", extra: "Día extra", partial: "Bloqueo por horas", blocked: "Bloqueado", closed: "Cerrado" };

type Props = {
  schedules: Schedule[];
  special: SpecialDates;
  /** Hoy en la zona de la marca. */
  today: string;
  onPick: (date: string, state: DayState) => void;
};

/** Lo que de verdad queda abierto al sumar horario, días extra y bloqueos. Tocar un día lo cierra o lo abre. */
export function AvailabilityCalendar({ schedules, special, today, onPick }: Props) {
  const [chosen, setChosen] = useState("");
  const [page, setPage] = useState(0);
  const schedule = schedules.find((item) => item.id === chosen) ?? schedules[0];
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const first = addDays(monday, page * WEEKS * 7);
  const days = Array.from({ length: WEEKS * 7 }, (_, index) => {
    const date = addDays(first, index);
    return { date, ...dayState(date, schedule.slots, schedule.timezone, special.extras, special.blocked) };
  });
  const month = (date: string) => MONTHS_LONG[Number(date.slice(5, 7)) - 1];
  const from = month(days[0].date);
  const to = month(days[days.length - 1].date);
  const present = (Object.keys(LEGEND) as DayState[]).filter((state) => days.some((day) => day.state === state && day.date >= today));

  return (
    <section aria-label="Calendario de disponibilidad" className="rounded-surface border border-line bg-surface-elevated p-3 sm:p-4">
      <div className="mb-1 flex items-center gap-1">
        <h2 aria-live="polite" className="min-w-0 flex-1 truncate pl-1 text-base font-semibold text-text-primary">{from === to ? from : `${from} y ${to.toLowerCase()}`}</h2>
        <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0} aria-label="Cuatro semanas antes" className={iconButtonClass({ variant: "ghost" })}>
          <HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setPage(page + 1)} disabled={page >= MAX_AHEAD} aria-label="Cuatro semanas después" className={iconButtonClass({ variant: "ghost" })}>
          <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden="true" />
        </button>
      </div>
      {schedules.length > 1 && (
        <select aria-label="Horario que muestra el calendario" value={schedule.id} onChange={(event) => setChosen(event.target.value)} className="mb-2 min-h-11 w-full rounded-control border border-line bg-surface-elevated px-3 text-sm text-text-primary lg:min-h-10">
          {schedules.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      )}
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-text-secondary" aria-hidden="true">
        {WEEKDAYS_FROM_MONDAY.map((day) => <span key={day} className="py-1">{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map(({ date, state, hours }) => {
          const past = date < today;
          const day = Number(date.slice(8));
          return (
            <button
              key={date}
              type="button"
              disabled={past}
              onClick={() => onPick(date, state)}
              aria-label={`${dayName(weekdayOf(date))} ${day} de ${month(date).toLowerCase()}: ${LEGEND[state].toLowerCase()}${state === "closed" || state === "blocked" ? "" : `, ${hoursText(hours)}`}`}
              aria-current={date === today ? "date" : undefined}
              title={past ? undefined : LEGEND[state]}
              className={cn(
                "crm-press relative flex min-h-11 min-w-0! items-center justify-center rounded-control text-sm tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus lg:min-h-10",
                past ? "text-text-secondary opacity-40" : cn(LOOK[state], "hover:brightness-95", state === "closed" && "hover:bg-nav-hover"),
              )}
            >
              <span className={cn(date === today && "underline decoration-2 underline-offset-4")}>{day}</span>
              {state === "partial" && !past && <span aria-hidden="true" className="absolute bottom-1 size-1.5 rounded-full bg-danger" />}
            </button>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-secondary">
        {present.map((state) => (
          <li key={state} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("relative flex size-4 items-center justify-center rounded-[4px] text-[12px] leading-none", LOOK[state], state === "closed" && "border border-line")}>
              {state === "partial" && <span className="size-1.5 rounded-full bg-danger" />}
              {state === "blocked" && "1"}
            </span>
            {LEGEND[state]}
          </li>
        ))}
      </ul>
    </section>
  );
}
