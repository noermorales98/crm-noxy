"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Calendar03Icon, Delete01Icon, PencilEdit01Icon } from "@hugeicons/core-free-icons";
import { ActionMenu, Block, Button, Chip, DataList, EmptyState, Enter, ErrorState, PageHeader, Skeleton, buttonClass } from "@/src/components/ui";
import { formatDateLabel } from "@/src/components/ui/date-time-math";
import { AvailabilityCalendar } from "@/src/components/scheduling/AvailabilityCalendar";
import { ScheduleDialog } from "@/src/components/scheduling/ScheduleDialog";
import { SpecialDateDialog, type SpecialDraft } from "@/src/components/scheduling/SpecialDateDialog";
import { WeekStrip } from "@/src/components/scheduling/WeekStrip";
import type { BlockedRow, ExtraRow, Schedule, SpecialDates } from "@/src/components/scheduling/types";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { useToast } from "@/src/context/ToastContext";
import { readBlocked, type DayState } from "@/src/lib/booking-hours";
import { utcToZonedParts } from "@/src/lib/manual-appointment";
import { timezoneLabel } from "@/src/lib/timezones";
import { vaultRequest } from "@/src/lib/vault-ui";

/** Fechas que se ven antes de «Ver todas». */
const SHOWN = 5;

type DateRow = { key: string; day: string; when: string; hours: string; draft: SpecialDraft };

function dateRows(special: SpecialDates): DateRow[] {
  const blocked = special.blocked.map((row: BlockedRow): DateRow => {
    const read = readBlocked(row, special.timezone);
    const days = read.from === read.to ? formatDateLabel(read.from) : `${formatDateLabel(read.from)} a ${formatDateLabel(read.to)}`;
    return { key: `b-${row.id}`, day: read.from, when: days, hours: read.allDay ? "Todo el día" : `${read.startTime} a ${read.endTime}`, draft: { id: row.id, mode: "block", ...read } };
  });
  const extras = special.extras.map((row: ExtraRow): DateRow => ({
    key: `e-${row.id}`,
    day: row.date,
    when: formatDateLabel(row.date),
    hours: `${row.startTime} a ${row.endTime}`,
    draft: { id: row.id, mode: "extra", title: row.title ?? "", from: row.date, to: row.date, allDay: false, startTime: row.startTime, endTime: row.endTime },
  }));
  return [...blocked, ...extras].sort((a, b) => a.day.localeCompare(b.day));
}

export default function AvailabilityPage() {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { setConfig, resetState } = useHeader();
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [special, setSpecial] = useState<SpecialDates | null>(null);
  const [failed, setFailed] = useState({ schedules: false, special: false });
  /** `null` = horario nuevo; `undefined` = ventana cerrada. */
  const [schedule, setSchedule] = useState<Schedule | null | undefined>();
  const [draft, setDraft] = useState<SpecialDraft | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    resetState();
    setConfig({ title: "Disponibilidad", pageHeader: true });
    return () => setConfig({});
  }, [resetState, setConfig]);

  const loadSchedules = useCallback(async () => {
    setFailed((prev) => ({ ...prev, schedules: false }));
    const result = await vaultRequest<Schedule[]>("cargar los horarios", "/api/availability");
    if (result.ok) setSchedules(result.data);
    else setFailed((prev) => ({ ...prev, schedules: true }));
  }, []);
  const loadSpecial = useCallback(async () => {
    setFailed((prev) => ({ ...prev, special: false }));
    const result = await vaultRequest<SpecialDates>("cargar las fechas especiales", "/api/availability/special");
    if (result.ok) setSpecial(result.data);
    else setFailed((prev) => ({ ...prev, special: true }));
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primera carga
    void loadSchedules();
    void loadSpecial();
  }, [loadSchedules, loadSpecial]);

  const rows = useMemo(() => (special ? dateRows(special) : []), [special]);
  const timezone = special?.timezone ?? "America/Cancun";
  const today = utcToZonedParts(new Date(), timezone).date;

  const newDate = (day = today, mode: SpecialDraft["mode"] = "block") =>
    setDraft({ mode, title: "", from: day, to: day, allDay: true, startTime: "09:00", endTime: mode === "extra" ? "14:00" : "18:00" });

  /** Un día con fecha especial se edita; uno abierto se cierra; uno cerrado se abre. */
  const pickDay = (day: string, state: DayState) => {
    const wanted = state === "extra" ? "extra" : state === "blocked" || state === "partial" ? "block" : null;
    const existing = wanted && rows.find((row) => row.draft.mode === wanted && row.draft.from <= day && row.draft.to >= day);
    if (existing) setDraft(existing.draft);
    else newDate(day, state === "closed" ? "extra" : "block");
  };

  const removeDate = async ({ draft: gone }: DateRow) => {
    const path = gone.mode === "block" ? "blocked" : "extended";
    const result = await vaultRequest("quitar la fecha", `/api/availability/${path}/${gone.id}`, "DELETE");
    void loadSpecial();
    if (!result.ok) return addToast(result.error, "error");
    const { title, from, to, allDay, startTime, endTime } = gone;
    const fields = { title, from, to, allDay, startTime, endTime };
    addToast(gone.mode === "block" ? "Bloqueo quitado" : "Día extra quitado", "success", {
      label: "Deshacer",
      onClick: async () => {
        const back = await vaultRequest("recuperar la fecha", `/api/availability/${path}`, "POST", gone.mode === "block" ? { ...fields, confirmed: true } : { ...fields, date: gone.from });
        addToast(back.ok ? "Fecha recuperada" : back.error, back.ok ? "success" : "error");
        void loadSpecial();
      },
    });
  };

  const removeSchedule = async (target: Schedule) => {
    const users = target.appointmentTypes?.map((type) => type.name) ?? [];
    if (users.length > 0) {
      // Borrarlo se llevaría esos tipos y sus citas.
      addToast(`No se puede eliminar: lo usan ${users.join(", ")}. Cámbiales el horario primero.`, "warning");
      return;
    }
    if (!(await confirm({ title: `¿Eliminar «${target.name}»?`, description: "Ningún tipo de cita lo usa. No se puede recuperar.", confirmText: "Eliminar", variant: "danger" }))) return;
    const result = await vaultRequest("eliminar el horario", `/api/availability/${target.id}`, "DELETE");
    addToast(result.ok ? "Horario eliminado" : result.error, result.ok ? "success" : "error");
    void loadSchedules();
  };

  const shownRows = all ? rows : rows.slice(0, SHOWN);
  return (
    <main className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader
          title="Disponibilidad"
          subtitle="Cuándo pueden reservar una cita contigo."
          actions={
            <>
              <Link href="/appointment-types" className={buttonClass({ variant: "outline", className: "max-sm:px-3" })}>
                <HugeiconsIcon icon={Calendar03Icon} size={16} aria-hidden="true" />
                <span className="max-sm:sr-only">Tipos de cita</span>
              </Link>
              <Button type="button" onClick={() => newDate()} disabled={!special}>
                <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
                Bloquear días
              </Button>
            </>
          }
        />
      </Enter>

      <Enter index={1}>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
          <Block title="Horarios" action={schedules?.length ? { label: "Nuevo horario", onClick: () => setSchedule(null) } : undefined}>
            {schedules ? (
              <DataList
                label="Horarios"
                rows={schedules}
                getKey={(item) => item.id}
                renderRow={(item) => (
                  <div className="w-full min-w-0 py-1.5">
                    <div className="mb-1.5 flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold text-text-primary">{item.name}</h3>
                        <p className="truncate text-xs text-text-secondary">
                          {timezoneLabel(item.timezone)} · {item.appointmentTypes?.length ? `Lo usan: ${item.appointmentTypes.map((type) => type.name).join(", ")}` : "Ningún tipo de cita lo usa"}
                        </p>
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={() => setSchedule(item)} aria-label={`Editar ${item.name}`}>Editar</Button>
                      <ActionMenu portal label={`Más acciones de ${item.name}`} items={[{ key: "delete", label: "Eliminar", icon: Delete01Icon, tone: "danger", onSelect: () => void removeSchedule(item) }]} />
                    </div>
                    <WeekStrip slots={item.slots} />
                  </div>
                )}
                empty={<EmptyState title="Sin horarios" body="Di qué días y horas atiendes para empezar a recibir citas." action={<Button type="button" onClick={() => setSchedule(null)}>Crear horario</Button>} />}
              />
            ) : failed.schedules ? (
              <ErrorState title="No se pudieron cargar los horarios" onRetry={loadSchedules} />
            ) : (
              <Skeleton shape="rows" count={2} label="Cargando horarios" />
            )}
          </Block>

          {schedules && schedules.length > 0 && special && (
            <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <AvailabilityCalendar schedules={schedules} special={special} today={today} onPick={pickDay} />
            </div>
          )}

          <Block title="Fechas especiales" action={special && rows.length > 0 ? { label: "Abrir horas extra", onClick: () => newDate(today, "extra") } : undefined}>
            {special ? (
              <>
                <DataList
                  label="Fechas especiales"
                  rows={shownRows}
                  getKey={(row) => row.key}
                  renderRow={(row) => (
                    <>
                      <button type="button" onClick={() => setDraft(row.draft)} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-control text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-ink">
                        <span className="w-full text-sm font-medium text-text-primary first-letter:uppercase">{row.when}</span>
                        <span className="w-full truncate text-xs text-text-secondary">{row.hours}{row.draft.title ? ` · ${row.draft.title}` : ""}</span>
                      </button>
                      <Chip tone={row.draft.mode === "block" ? "late" : "done"}>{row.draft.mode === "block" ? "Cerrado" : "Extra"}</Chip>
                      <ActionMenu
                        portal
                        label={`Acciones de ${row.when}, ${row.hours}`}
                        items={[
                          { key: "edit", label: "Editar", icon: PencilEdit01Icon, onSelect: () => setDraft(row.draft) },
                          { key: "delete", label: "Quitar", icon: Delete01Icon, tone: "danger", onSelect: () => void removeDate(row) },
                        ]}
                      />
                    </>
                  )}
                  empty={
                    <EmptyState
                      title="Sin fechas especiales"
                      body="Aquí salen tus vacaciones, los días que cierras y los que abres de más."
                      action={<Button type="button" variant="outline" onClick={() => newDate(today, "extra")}>Abrir horas extra</Button>}
                    />
                  }
                />
                {rows.length > SHOWN && (
                  <div className="border-t border-line px-2 py-1">
                    <Button type="button" variant="link" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Ver menos" : `Ver las ${rows.length}`}</Button>
                  </div>
                )}
              </>
            ) : failed.special ? (
              <ErrorState title="No se pudieron cargar las fechas especiales" onRetry={loadSpecial} />
            ) : (
              <Skeleton shape="rows" count={2} label="Cargando fechas especiales" />
            )}
          </Block>
        </div>
      </Enter>

      {schedule !== undefined && (
        <ScheduleDialog
          schedule={schedule}
          timezone={timezone}
          onClose={() => setSchedule(undefined)}
          onSaved={(created) => {
            setSchedule(undefined);
            void loadSchedules();
            if (created) addToast("Horario creado. Ahora crea un tipo de cita que lo use", "success");
            else addToast("Horario guardado", "success");
          }}
        />
      )}
      {draft && (
        <SpecialDateDialog
          key={draft.id ?? `${draft.mode}-${draft.from}`}
          draft={draft}
          timezone={timezone}
          today={today}
          onClose={() => setDraft(null)}
          onSaved={(message) => {
            setDraft(null);
            addToast(message, "success");
            void loadSpecial();
          }}
        />
      )}
    </main>
  );
}
