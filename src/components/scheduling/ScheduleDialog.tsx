"use client";

import { useState } from "react";
import { Add01Icon, Copy01Icon, Delete01Icon } from "@hugeicons/core-free-icons";
import { ActionMenu, Button, Dialog } from "@/src/components/ui";
import FormError from "@/src/components/vault/FormError";
import { useConfirm } from "@/src/context/ConfirmContext";
import { input } from "@/src/lib/crm-ui";
import { WEEK, weekErrors, type Hours, type WeekSlot } from "@/src/lib/booking-hours";
import { timezoneOptions, utcOffset } from "@/src/lib/timezones";
import { vaultRequest } from "@/src/lib/vault-ui";
import { dayName, dayShort, slotsOf } from "@/src/lib/week-summary";
import { Field } from "./Field";
import type { Schedule } from "./types";

/** En el teléfono el campo abre su reloj al tocarlo: sin el icono cabe la hora con «a. m.» o «p. m.». */
const TIME = `${input} min-w-0 flex-1 px-2! py-1! max-sm:[&::-webkit-calendar-picker-indicator]:hidden`;

type Week = Record<number, Hours[]>;
const DEFAULT: Hours = { startTime: "09:00", endTime: "18:00" };

const toWeek = (slots: WeekSlot[]): Week => Object.fromEntries(WEEK.map((day) => [day, slotsOf(slots, day).map(({ startTime, endTime }) => ({ startTime, endTime }))]));
const toSlots = (week: Week): WeekSlot[] => WEEK.flatMap((day) => week[day].map((hours) => ({ dayOfWeek: day, ...hours })));

/** Siguiente tramo que se propone: una hora después del último, si cabe antes de medianoche. */
function nextHours(last: Hours): Hours {
  const hour = Math.min(22, (Number(last.endTime.slice(0, 2)) || 0) + 1);
  const pad = (value: number) => String(value).padStart(2, "0");
  return { startTime: `${pad(hour)}:00`, endTime: `${pad(Math.min(23, hour + 3))}:00` };
}

type Props = { schedule: Schedule | null; timezone: string; onClose: () => void; onSaved: (created: boolean) => void };

export function ScheduleDialog({ schedule, timezone: orgTimezone, onClose, onSaved }: Props) {
  const { confirm } = useConfirm();
  const [initial] = useState(() => ({
    name: schedule?.name ?? "",
    timezone: schedule?.timezone ?? orgTimezone,
    week: schedule ? toWeek(schedule.slots) : (Object.fromEntries(WEEK.map((day) => [day, day >= 1 && day <= 5 ? [{ ...DEFAULT }] : []])) as Week),
  }));
  const [name, setName] = useState(initial.name);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [week, setWeek] = useState<Week>(initial.week);
  const [errors, setErrors] = useState<{ name?: string; days: Record<number, string>; form: string }>({ days: {}, form: "" });
  const [busy, setBusy] = useState(false);

  const weekDirty = JSON.stringify(week) !== JSON.stringify(initial.week);
  const setDay = (day: number, hours: Hours[]) => {
    setWeek((prev) => ({ ...prev, [day]: hours }));
    setErrors((prev) => ({ ...prev, days: { ...prev.days, [day]: "" } }));
  };
  const setHours = (day: number, index: number, patch: Partial<Hours>) => setDay(day, week[day].map((hours, at) => (at === index ? { ...hours, ...patch } : hours)));

  const close = async () => {
    if (busy) return;
    if (name !== initial.name || timezone !== initial.timezone || weekDirty) {
      const ok = await confirm({ title: "¿Descartar los cambios?", description: "Lo que cambiaste en este horario se perderá.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" });
      if (!ok) return;
    }
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const slots = toSlots(week);
    const days = weekErrors(slots);
    const nameError = name.trim() ? undefined : "Escribe un nombre.";
    if (nameError || Object.keys(days).length > 0) return setErrors({ name: nameError, days, form: "" });
    setBusy(true);
    const result = await vaultRequest(
      "guardar el horario",
      schedule ? `/api/availability/${schedule.id}` : "/api/availability",
      schedule ? "PUT" : "POST",
      // Las horas solo viajan si cambiaron: así corregir el nombre no pisa las que otra persona acabe de guardar.
      { name, timezone, ...(schedule && !weekDirty ? {} : { slots }) },
    );
    setBusy(false);
    if (!result.ok) return setErrors({ days: (result.data as { days?: Record<number, string> } | null)?.days ?? {}, form: result.error });
    onSaved(!schedule);
  };

  const users = schedule?.appointmentTypes?.map((type) => type.name) ?? [];
  return (
    <Dialog
      wide
      title={schedule ? "Editar horario" : "Nuevo horario"}
      onClose={close}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={close} disabled={busy}>Cancelar</Button>
          <Button type="submit" form="schedule-form" disabled={busy}>{busy ? "Guardando…" : schedule ? "Guardar cambios" : "Crear horario"}</Button>
        </>
      }
    >
      <form id="schedule-form" noValidate onSubmit={submit} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 items-start gap-3">
          <Field label="Nombre" error={errors.name}>
            <input value={name} onChange={(event) => { setName(event.target.value); setErrors((prev) => ({ ...prev, name: undefined })); }} className={input} placeholder="Horario laboral" autoComplete="off" />
          </Field>
          <Field label="Zona horaria">
            <select value={timezone} onChange={(event) => setTimezone(event.target.value)} className={input}>
              {timezoneOptions(timezone).map(({ group, zones }) => (
                <optgroup key={group} label={group}>
                  {zones.map(({ zone, cities }) => <option key={zone} value={zone}>{cities} ({utcOffset(zone)})</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
        </div>

        <ul aria-label="Días y horas" className="divide-y divide-line">
          {WEEK.map((day) => {
            const hours = week[day];
            const open = hours.length > 0;
            const error = errors.days[day];
            return (
              <li key={day} className="py-0.5">
                {(open ? hours : [null]).map((item, index) => (
                  <div key={index} className="flex min-h-11 items-center gap-1.5 sm:gap-2">
                    {index === 0 ? (
                      <label data-check-ignore-tap className="flex min-h-11 w-16 shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-text-primary sm:w-28">
                        <input type="checkbox" checked={open} onChange={(event) => setDay(day, event.target.checked ? [{ ...DEFAULT }] : [])} className="size-4 min-h-0! min-w-0! shrink-0 accent-action-ink" />
                        <span className="sm:hidden" aria-hidden="true">{dayShort(day)}</span>
                        <span className="max-sm:sr-only">{dayName(day)}</span>
                      </label>
                    ) : (
                      <span className="w-16 shrink-0 text-right text-sm text-text-secondary sm:w-28">y</span>
                    )}
                    {item ? (
                      <>
                        <input type="time" aria-label={`${dayName(day)}, desde${index ? ` (tramo ${index + 1})` : ""}`} aria-invalid={error ? true : undefined} value={item.startTime} onChange={(event) => setHours(day, index, { startTime: event.target.value })} className={TIME} />
                        <span className="text-sm text-text-secondary">a</span>
                        <input type="time" aria-label={`${dayName(day)}, hasta${index ? ` (tramo ${index + 1})` : ""}`} aria-invalid={error ? true : undefined} value={item.endTime} onChange={(event) => setHours(day, index, { endTime: event.target.value })} className={TIME} />
                        <ActionMenu
                          portal
                          label={`Opciones de ${dayName(day)}${index ? `, tramo ${index + 1}` : ""}`}
                          items={[
                            { key: "add", label: "Añadir otro tramo", icon: Add01Icon, onSelect: () => setDay(day, [...hours, nextHours(hours[hours.length - 1])]) },
                            { key: "copy", label: "Copiar a los días abiertos", icon: Copy01Icon, onSelect: () => setWeek((prev) => Object.fromEntries(WEEK.map((other) => [other, prev[other].length > 0 ? hours.map((entry) => ({ ...entry })) : []]))) },
                            ...(hours.length > 1 ? [{ key: "remove", label: "Quitar este tramo", icon: Delete01Icon, tone: "danger" as const, onSelect: () => setDay(day, hours.filter((_, at) => at !== index)) }] : []),
                          ]}
                          menuClassName="w-60"
                        />
                      </>
                    ) : (
                      <span className="text-sm text-text-secondary">Cerrado</span>
                    )}
                  </div>
                ))}
                {error && <p role="alert" className="pb-1.5 text-xs text-danger">{error}</p>}
              </li>
            );
          })}
        </ul>
        {users.length > 0 && <p className="text-xs text-text-secondary">El cambio se aplica a: {users.join(", ")}. Las citas ya reservadas no se mueven.</p>}
        <FormError>{errors.form}</FormError>
      </form>
    </Dialog>
  );
}
