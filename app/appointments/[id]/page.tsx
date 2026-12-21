"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Cancel01Icon, CheckmarkCircle01Icon, Delete02Icon, PencilEdit01Icon, Undo02Icon, UserRemove01Icon } from "@hugeicons/core-free-icons";
import AppointmentHeader, { SuggestStepsMenu, type AppointmentMenuAction } from "@/src/components/appointments/AppointmentHeader";
import AppointmentInfoCard from "@/src/components/appointments/AppointmentInfoCard";
import { useAppointmentStatus } from "@/src/components/appointments/useAppointmentStatus";
import { ManualAppointmentDialog } from "@/src/components/ManualAppointmentDialog";
import { needsResult, statusActionsFor, type StatusAction } from "@/src/lib/appointment-groups";
import { NOTE_SOURCE_INFO, requestAppointmentAction, type NoteSource } from "@/src/lib/appointment-actions";
import { AppointmentMeetingPanel } from "@/src/components/AppointmentMeetingPanel";
import { NextSteps, useAppointmentSuggestions } from "@/src/components/AppointmentSuggestions";
import { buttonClass, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { useHeader } from "@/src/context/HeaderContext";

type Detail = {
  id: string;
  title: string | null;
  startTime: string;
  endTime: string;
  status: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string | null;
  notes: string | null;
  appointmentType: { id: string; name: string; location: string | null } | null;
  contact: { id: string; firstName: string; lastName: string | null; email: string | null } | null;
  deal: { id: string; title: string } | null;
};

const day = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(/\./g, "");
const clock = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });

// «Volver a sugerir» junto al título de «Siguientes pasos»: un botón de icono con su desplegable de modelo.
const ICON_BTN =
  "crm-press inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-text-secondary-strong outline-none hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:min-h-8";

const STATUS_ICONS = { complete: CheckmarkCircle01Icon, no_show: UserRemove01Icon, cancel: Cancel01Icon, reopen: Undo02Icon } as const;
const STATUS_HINTS: Record<StatusAction["key"], string> = {
  complete: "La cita se hizo: pasa a «Anteriores».",
  no_show: "El invitado no llegó: queda registrado para medir la asistencia.",
  cancel: "Libera el horario y la quita de Google Calendar; puedes avisar al invitado por correo.",
  reopen: "Vuelve a quedar confirmada.",
};

/**
 * Página de una cita en tres columnas (escritorio): los datos de la cita con sus acciones, la nota de la reunión por
 * secciones y «Siguientes pasos». En móvil una sola columna: datos, pasos y nota (en una cita futura, la nota antes que
 * los pasos, que aún no existen).
 */
export default function AppointmentPage() {
  const { id } = useParams<{ id: string }>();
  const { setConfig, resetState } = useHeader();
  const [appointment, setAppointment] = useState<Detail | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const loadedId = useRef<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [notesInfo, setNotesInfo] = useState<{ count: number; sources: NoteSource[] } | null>(null);
  const router = useRouter();
  // Recargar tras un cambio no vuelve a mostrar el esqueleto: la cita se queda a la vista mientras llega la nueva.
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const { setStatus, cancel, remove } = useAppointmentStatus(reload);
  const suggestions = useAppointmentSuggestions(state === "ready" && appointment ? appointment.id : null);

  useEffect(() => {
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Solo una recarga de la misma cita la deja a la vista; otra cita (otro `id` en la URL) pasa por el esqueleto.
    setState((current) => (current === "ready" && loadedId.current === id ? current : "loading"));
    fetch(`/api/appointments/${id}`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404) return setState("missing");
        if (!res.ok) return setState("error");
        setAppointment((await res.json()) as Detail);
        loadedId.current = id;
        setState("ready");
      })
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const title = appointment ? appointment.title?.trim() || appointment.appointmentType?.name || appointment.guestName : "Cita";
  // «Ahora» se fija al llegar la cita: el aviso «Falta registrar resultado» y las acciones se calculan contra ese instante.
  const now = useMemo(() => new Date(), [appointment]); // eslint-disable-line react-hooks/exhaustive-deps
  const pending = appointment ? needsResult(appointment, now) : false;
  // Solo una cita confirmada que aún no termina tendrá reunión: una cancelada no ofrece unirse ni promete notas.
  const upcoming = appointment ? appointment.status === "CONFIRMED" && new Date(appointment.endTime) > now : false;
  const statusActions = appointment ? statusActionsFor(appointment, now) : [];
  const runStatus = (action: StatusAction) => {
    if (!appointment) return;
    void (action.key === "cancel" ? cancel(appointment) : setStatus(appointment.id, action.status, action.done));
  };
  const menuActions: AppointmentMenuAction[] = appointment
    ? [
        { key: "edit", icon: PencilEdit01Icon, title: "Editar o reprogramar", hint: "Cambia fecha, hora, tipo, persona o descripción.", onSelect: () => setEditing(true) },
        ...statusActions.map((action) => ({ key: action.key, icon: STATUS_ICONS[action.key], title: action.label, hint: STATUS_HINTS[action.key], danger: action.tone === "danger", onSelect: () => runStatus(action) })),
        {
          key: "delete",
          icon: Delete02Icon,
          title: "Eliminar cita",
          hint: "Se borra para siempre, con sus datos; no se puede deshacer.",
          danger: true,
          onSelect: () => void remove(appointment).then((gone) => gone && router.push("/appointments")),
        },
      ]
    : [];

  // La cabecera de la cita lleva el título y el botón de volver: la barra general de la hoja no se repite.
  useEffect(() => {
    setConfig({ title, backHref: "/appointments", pageHeader: true });
    return () => setConfig({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  // Sin saber cuántas notas hay (cargando o error) no se esconde «Sugerir pasos».
  const hasNotes = notesInfo === null || notesInfo.count > 0;
  // Con una sola fuente se nombra («la nota de Granola»); con varias, solo «las notas».
  const single = notesInfo && notesInfo.count > 0 && notesInfo.sources.length === 1 ? NOTE_SOURCE_INFO[notesInfo.sources[0]].label : null;
  const sourceName = single ? (notesInfo!.sources[0] === "MANUAL" ? "escrita" : `de ${single}`) : null;
  const sourceLabel = sourceName ? `${notesInfo!.count === 1 ? "la nota" : "las notas"} ${sourceName}` : null;
  // Cabecera y cuerpo comparten los mismos bordes.
  const container = "mx-auto w-full max-w-[1600px] px-4 sm:px-6";

  const resultActions = statusActions
    .filter((action) => action.key === "complete" || action.key === "no_show")
    .map((action) => ({
      key: action.key,
      label: action.label,
      onSelect: () => {
        // El aviso desaparece al guardarse el resultado: el foco pasa a los datos de la cita, donde cambia el estado.
        document.getElementById("appointment-info")?.focus();
        runStatus(action);
      },
    }));

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {state === "ready" && appointment && <AppointmentHeader appointmentId={appointment.id} title={title} appointmentActions={menuActions} container={container} />}

      <div className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-y-auto overflow-x-hidden lg:overflow-hidden">
        {state === "loading" && (
          <div className={`${container} py-6`}>
            <Skeleton shape="rows" count={3} label="Cargando la cita" />
          </div>
        )}
        {state === "missing" && (
          <div className={`${container} py-6`}>
            <EmptyState title="Cita no encontrada" body="Puede que se haya eliminado o que no pertenezca a esta organización." />
          </div>
        )}
        {state === "error" && (
          <div className={`${container} py-6`}>
            <ErrorState title="No se pudo cargar la cita" onRetry={() => setAttempt((n) => n + 1)} />
          </div>
        )}

        {state === "ready" && appointment && (
          // Escritorio: tres columnas del alto de la pantalla; la nota y los pasos se desplazan dentro de su columna.
          // pb-24 en móvil: el asistente flotante no tapa lo último de la página.
          <div className={`${container} grid gap-4 pb-24 pt-4 lg:h-full lg:grid-cols-[15rem_minmax(0,1fr)_20rem] lg:gap-5 lg:pb-5 lg:pt-5 xl:grid-cols-[16rem_minmax(0,1fr)_22rem]`}>
            <div className="lg:min-h-0 lg:overflow-y-auto">
              <AppointmentInfoCard
                status={appointment.status}
                needsResult={pending}
                upcoming={upcoming}
                date={day(appointment.startTime)}
                time={`${clock(appointment.startTime)} – ${clock(appointment.endTime)}`}
                person={
                  appointment.contact
                    ? { name: `${appointment.contact.firstName} ${appointment.contact.lastName ?? ""}`.trim(), href: `/contacts/${appointment.contact.id}` }
                    : { name: appointment.guestName }
                }
                deal={appointment.deal ? { title: appointment.deal.title, href: `/pipeline/${appointment.deal.id}` } : null}
                details={{ typeName: appointment.appointmentType?.name ?? null, location: appointment.appointmentType?.location ?? null, email: appointment.guestEmail || null, phone: appointment.guestPhone }}
                description={appointment.notes?.trim() || null}
                resultActions={pending ? resultActions : []}
                onEdit={() => setEditing(true)}
                onWritePrep={() => requestAppointmentAction("write")}
              />
            </div>

            <section aria-label="Nota de la reunión" className={`${upcoming ? "order-1" : "order-2"} lg:order-none lg:min-h-0 lg:overflow-y-auto lg:pr-1`}>
              <AppointmentMeetingPanel appointmentId={appointment.id} upcoming={upcoming} appointmentStart={appointment.startTime} onNotesCount={setNotesInfo} />
            </section>

            {/* lg:pb-20: el asistente flotante (abajo a la derecha) no tapa el pie de la columna. */}
            <div className={`${upcoming ? "order-2" : "order-1"} lg:order-none lg:min-h-0 lg:pb-20`}>
              <NextSteps
                state={suggestions}
                sourceLabel={sourceLabel}
                hasNotes={upcoming ? (notesInfo?.count ?? 0) > 0 : hasNotes}
                upcoming={upcoming}
                suggestMenu={(compact) => <SuggestStepsMenu compact={compact} triggerClass={compact ? ICON_BTN : buttonClass({ variant: "primary", size: "sm" })} />}
              />
            </div>
          </div>
        )}
      </div>

      {appointment && (
        <ManualAppointmentDialog open={editing} appointment={appointment} onClose={() => setEditing(false)} onCreated={reload} />
      )}
    </main>
  );
}
