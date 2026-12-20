"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Delete02Icon,
  Mail01Icon,
  Note01Icon,
  Search01Icon,
  PencilEdit01Icon,
  CallIcon,
  Undo02Icon,
  UserRemove01Icon,
} from "@hugeicons/core-free-icons";
import { useToast } from "@/src/context/ToastContext";
import { useHeader } from "@/src/context/HeaderContext";
import { ManualAppointmentDialog, type EditableAppointment } from "@/src/components/ManualAppointmentDialog";
import { ActionMenu, Button, Chip, DataList, EmptyState, Enter, ErrorState, FilterBar, PageHeader, Segmented, Skeleton, type ActionMenuItem, type ChipTone } from "@/src/components/ui";
import { appointmentTabCounts, filterAppointments, groupAppointmentsByDay, needsResult, searchAppointments, statusActionsFor, todaySummary, type AppointmentTab, type StatusAction } from "@/src/lib/appointment-groups";
import { useAppointmentStatus } from "@/src/components/appointments/useAppointmentStatus";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { useCreateIntent } from "@/src/hooks/useCreateIntent";

type AppointmentRow = EditableAppointment & {
  status: string;
  appointmentType: { id: string; name?: string | null; color?: string | null } | null;
};

const STATUS_TONES: Record<string, ChipTone> = { CONFIRMED: "neutral", COMPLETED: "done", CANCELLED: "late", NO_SHOW: "warn" };
const STATUS_LABELS: Record<string, string> = { CONFIRMED: "Confirmada", COMPLETED: "Completada", CANCELLED: "Cancelada", NO_SHOW: "No asistió" };

/** La lista abre con las citas de los últimos 90 días en adelante; las más antiguas se piden aparte. */
const WINDOW_DAYS = 90;

const TABS: { key: AppointmentTab; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "upcoming", label: "Próximas" },
  { key: "past", label: "Anteriores" },
  { key: "cancelled", label: "Canceladas" },
];

const EMPTY: Record<AppointmentTab, { title: string; body: string }> = {
  upcoming: { title: "No tienes citas próximas", body: "Crea una con «Nueva cita» o comparte tu enlace de agenda para que te reserven." },
  past: { title: "Aún no hay citas anteriores", body: "Las citas que ya pasaron o que marques como completadas aparecen aquí." },
  cancelled: { title: "No hay citas canceladas", body: "Cuando canceles una cita quedará aquí y su horario se libera." },
  all: { title: "Sin citas", body: "Las citas que agenden tus clientes o que crees a mano aparecerán aquí." },
};

const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
const inputCls = "w-full min-h-11 rounded-control border border-line bg-surface-elevated px-3 text-sm text-text-primary placeholder:text-text-secondary lg:min-h-10";
const minutesBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<AppointmentTab>("upcoming");
  const [search, setSearch] = useState("");
  const [fullHistory, setFullHistory] = useState(false);
  const [showNew, setShowNew] = useState(false);
  useCreateIntent("cita", () => setShowNew(true));
  const [editing, setEditing] = useState<AppointmentRow | null>(null);
  // Solo la primera carga (sin datos todavía) muestra el esqueleto; una recarga no hace parpadear la cabecera.
  const firstLoad = isLoading && appointments.length === 0 && !loadError;
  const { addToast } = useToast();
  const { setConfig, resetState } = useHeader();
  const router = useRouter();

  // «Ahora» se fija al cargar los datos: las pestañas y los avisos «Por cerrar» se calculan contra ese instante.
  const now = useMemo(() => new Date(), [appointments]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => appointmentTabCounts(appointments, now), [appointments, now]);

  // `refresh`: recarga tras una acción; si falla, la lista ya cargada se queda y se avisa con un toast.
  const latestRequest = useRef(0);
  const fetchAppointments = useCallback(
    async ({ refresh = false }: { refresh?: boolean } = {}) => {
      const request = ++latestRequest.current;
      setIsLoading(true);
      if (!refresh) setLoadError(false);
      let ok = false;
      try {
        const from = fullHistory ? "" : `?from=${encodeURIComponent(new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString())}`;
        const res = await fetch(`/api/appointments${from}`);
        if (res.ok) {
          const rows = await res.json();
          // Una respuesta vieja (p. ej. la ventana de 90 días) no pisa a la más reciente.
          if (request !== latestRequest.current) return;
          setAppointments(rows);
          setLoadError(false);
          ok = true;
        }
      } catch {
        // se trata abajo
      }
      if (!ok) {
        if (refresh) addToast("No se pudo actualizar la lista de citas.", "error");
        else setLoadError(true);
      }
      setIsLoading(false);
    },
    [addToast, fullHistory],
  );

  useEffect(() => {
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setConfig({ title: "Citas", titleBadge: firstLoad ? undefined : counts.upcoming, pageHeader: true });
    return () => setConfig({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstLoad, counts.upcoming]);

  useEffect(() => {
    void fetchAppointments();
  }, [fetchAppointments]);

  const refreshAfterChange = useCallback(() => void fetchAppointments({ refresh: true }), [fetchAppointments]);
  const { setStatus, cancel, remove } = useAppointmentStatus(refreshAfterChange);

  // Todas las acciones viven en un menú; las destructivas (cancelar, eliminar) van al final, en rojo y con confirmación.
  const STATUS_ICONS = { complete: CheckmarkCircle01Icon, no_show: UserRemove01Icon, cancel: Cancel01Icon, reopen: Undo02Icon } as const;
  const runStatus = (appt: AppointmentRow, action: StatusAction) =>
    action.key === "cancel" ? void cancel(appt) : void setStatus(appt.id, action.status, action.done);
  const menuFor = (appt: AppointmentRow): ActionMenuItem[] => [
    { key: "edit", label: "Editar o reprogramar", icon: PencilEdit01Icon, onSelect: () => setEditing(appt) },
    { key: "meeting", label: "Abrir la cita", icon: Note01Icon, onSelect: () => router.push(`/appointments/${appt.id}`) },
    ...statusActionsFor(appt, now).map((action): ActionMenuItem => ({ key: action.key, label: action.label, icon: STATUS_ICONS[action.key], tone: action.tone, onSelect: () => runStatus(appt, action) })),
    { key: "delete", label: "Eliminar", icon: Delete02Icon, tone: "danger", onSelect: () => void remove(appt).then((gone) => gone && refreshAfterChange()) },
  ];

  const renderRow = (appt: AppointmentRow) => {
    const isOver = needsResult(appt, now);
    const title = appt.title?.trim() || appt.appointmentType?.name || "Cita";
    const person = appt.guestName && appt.guestName !== appt.title ? appt.guestName : null;
    const accent = appt.appointmentType?.color || "var(--color-line)";
    const details = [person, appt.title?.trim() ? appt.appointmentType?.name : null].filter(Boolean).join(" · ");
    return (
      <div className="flex w-full items-start gap-3 py-1.5 sm:gap-4">
        <div className="w-[4.5rem] shrink-0 border-l-2 pl-3 sm:w-24" style={{ borderColor: accent }}>
          <p className="text-sm font-semibold tabular-nums text-text-primary">{clock(appt.startTime)}</p>
          <p className="text-xs tabular-nums text-text-secondary">{minutesBetween(appt.startTime, appt.endTime)} min</p>
        </div>

        <div className={`min-w-0 flex-1 ${appt.status === "CANCELLED" ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={`/appointments/${appt.id}`} className="truncate text-sm font-semibold text-text-primary hover:underline focus-visible:underline">{title}</Link>
            {!appt.appointmentType && <Chip>Apartado</Chip>}
            {isOver ? <Chip tone="warn">Falta registrar resultado</Chip> : <Chip tone={STATUS_TONES[appt.status] ?? "neutral"}>{STATUS_LABELS[appt.status] ?? appt.status}</Chip>}
          </div>
          {details && <p className="mt-0.5 truncate text-sm text-text-secondary">{details}</p>}
          {(appt.guestEmail || appt.guestPhone) && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-text-secondary">
              {appt.guestPhone && (
                <a href={`tel:${appt.guestPhone}`} className="inline-flex min-h-11 items-center gap-1 tabular-nums hover:text-text-primary lg:min-h-0">
                  <HugeiconsIcon icon={CallIcon} size={12} />
                  {appt.guestPhone}
                </a>
              )}
              {appt.guestEmail && (
                <a href={`mailto:${appt.guestEmail}`} className="inline-flex min-h-11 min-w-0 items-center gap-1 hover:text-text-primary lg:min-h-0">
                  <HugeiconsIcon icon={Mail01Icon} size={12} />
                  <span className="truncate">{appt.guestEmail}</span>
                </a>
              )}
            </p>
          )}
          {appt.notes && <p className="mt-1 line-clamp-2 text-sm text-text-secondary">{appt.notes}</p>}
          {isOver && (
            <div className="mt-2 flex flex-wrap gap-2">
              {statusActionsFor(appt, now)
                .filter((action) => action.key === "complete" || action.key === "no_show")
                .map((action) => (
                  <Button key={action.key} size="sm" variant="secondary" onClick={() => runStatus(appt, action)}>{action.label}</Button>
                ))}
            </div>
          )}
        </div>

        <ActionMenu label={`Acciones de la cita «${title}»`} items={menuFor(appt)} />
      </div>
    );
  };

  const visible = searchAppointments(filterAppointments(appointments, tab, now), search);
  const groups = groupAppointmentsByDay(visible, browserTimezone(), now, tab === "upcoming" ? "asc" : "desc");
  const summary = useMemo(() => todaySummary(appointments, browserTimezone(), now), [appointments, now]);
  const subtitle = summary.next
    ? `${summary.today > 0 ? `${summary.today} ${summary.today === 1 ? "cita hoy" : "citas hoy"} · ` : ""}siguiente ${summary.next.day === "Hoy" ? "" : `${summary.next.day.toLowerCase()} `}a las ${clock(summary.next.startTime)}${summary.next.who ? ` con ${summary.next.who}` : ""}`
    : `${counts.upcoming} próximas`;
  const partial = !fullHistory;

  return (
    <main className="crm-mobile-bottom-clearance flex-1 min-h-0 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <div className="mx-auto max-w-4xl">
        <Enter index={0}>
          <PageHeader
            subtitleOnMobile
          title="Citas"
            subtitle={firstLoad ? "Cargando citas…" : subtitle}
            actions={
              <Button
                type="button"
                onClick={() => setShowNew(true)}
              >
                <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
                <ShortLabel verb="Nueva" noun="cita" />
              </Button>
            }
          />
        </Enter>
        <Enter index={1}>
          <FilterBar
            search={
              <div className="relative">
                <HugeiconsIcon icon={Search01Icon} size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Buscar citas"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar por persona, título o correo"
                  className={`${inputCls} pl-9`}
                />
              </div>
            }
            segments={
              <Segmented
                label="Vista de las citas"
                value={tab}
                onChange={(value) => setTab(value as AppointmentTab)}
                options={TABS.map((item) => ({ value: item.key, label: `${item.label} · ${counts[item.key]}${partial && item.key !== "upcoming" ? "+" : ""}` }))}
              />
            }
          />
        </Enter>
        <Enter index={2}>
          {firstLoad ? (
            <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
              <Skeleton shape="rows" count={4} label="Cargando citas" />
            </div>
          ) : loadError && appointments.length === 0 ? (
            <div className="rounded-surface border border-line bg-surface-elevated">
              <ErrorState title="No se pudieron cargar las citas" onRetry={() => void fetchAppointments()} />
            </div>
          ) : groups.length === 0 ? (
            <div className="rounded-surface border border-line bg-surface-elevated">
              {search.trim() ? <EmptyState title="Sin resultados" body={`Ninguna cita coincide con «${search.trim()}» en esta vista.`} /> : <EmptyState title={EMPTY[tab].title} body={EMPTY[tab].body} />}
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((group) => (
                <section key={group.key} aria-label={group.label}>
                  <h2 className="mb-2 flex items-baseline gap-2 px-1 text-sm font-semibold text-text-primary">
                    {group.label}
                    <span className="text-xs font-normal tabular-nums text-text-secondary">{group.items.length}</span>
                  </h2>
                  <div className="rounded-surface border border-line bg-surface-elevated">
                    <DataList
                      label={`Citas: ${group.label}`}
                      rows={group.items}
                      getKey={(appt) => appt.id}
                      renderRow={renderRow}
                      empty={<EmptyState title="Sin citas este día" />}
                    />
                  </div>
                </section>
              ))}
            </div>
          )}
          {partial && tab !== "upcoming" && !firstLoad && !loadError && (
            <div className="mt-4 flex justify-center">
              <Button variant="secondary" onClick={() => setFullHistory(true)}>Cargar citas de hace más de {WINDOW_DAYS} días</Button>
            </div>
          )}
        </Enter>
      </div>

      <ManualAppointmentDialog open={showNew} onClose={() => setShowNew(false)} onCreated={() => void fetchAppointments({ refresh: true })} />
      <ManualAppointmentDialog
        open={editing !== null}
        appointment={editing}
        onClose={() => setEditing(null)}
        onCreated={() => void fetchAppointments({ refresh: true })}
      />
    </main>
  );
}
