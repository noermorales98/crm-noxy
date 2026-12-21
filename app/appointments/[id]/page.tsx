"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, CheckmarkCircle01Icon, Delete02Icon, NoteAddIcon, PencilEdit01Icon, Tick02Icon, Undo02Icon, UserRemove01Icon } from "@hugeicons/core-free-icons";
import AppointmentHeader, { type AppointmentMenuAction } from "@/src/components/appointments/AppointmentHeader";
import { useAppointmentStatus } from "@/src/components/appointments/useAppointmentStatus";
import { ManualAppointmentDialog } from "@/src/components/ManualAppointmentDialog";
import { needsResult, statusActionsFor, type StatusAction } from "@/src/lib/appointment-groups";
import { NOTE_SOURCE_INFO, requestAppointmentAction, type NoteSource } from "@/src/lib/appointment-actions";
import { AppointmentMeetingPanel } from "@/src/components/AppointmentMeetingPanel";
import { DecidedSummary, NextSessionCard, NextSteps, useAppointmentSuggestions } from "@/src/components/AppointmentSuggestions";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { Button, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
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

const STATUS_ICONS = { complete: CheckmarkCircle01Icon, no_show: UserRemove01Icon, cancel: Cancel01Icon, reopen: Undo02Icon } as const;
const STATUS_HINTS: Record<StatusAction["key"], string> = {
  complete: "La cita se hizo: pasa a «Anteriores».",
  no_show: "El invitado no llegó: queda registrado para medir la asistencia.",
  cancel: "Libera el horario y la quita de Google Calendar; puedes avisar al invitado por correo.",
  reopen: "Vuelve a quedar confirmada.",
};

/**
 * Una fase de la cita sobre el riel: un punto, el nombre de la fase, una línea de contexto y su contenido. La fase que
 * manda (la primera) lleva el punto en el color de acción. `collapsed` la deja en una línea que se abre al pulsarla.
 */
function Phase({ id, name, context, aside, active = false, done = false, collapsed = false, children }: { id: string; name: string; context?: ReactNode; aside?: ReactNode; active?: boolean; done?: boolean; collapsed?: boolean; children: ReactNode }) {
  // Anillo de 19 px centrado en el riel: «ahora» con punto dentro, «hecho» con palomita, lo demás vacío.
  const marker = (
    <span
      aria-hidden="true"
      className={`absolute -left-[34px] top-0.5 flex size-[19px] items-center justify-center rounded-full border-2 bg-surface-app ${active ? "border-action-primary" : "border-line"}`}
    >
      {active ? <span className="size-[7px] rounded-full bg-action-primary" /> : done ? <HugeiconsIcon icon={Tick02Icon} size={11} className="text-text-secondary-strong" /> : null}
    </span>
  );
  const heading = (
    <>
      <h2 id={`${id}-title`} className="text-base font-semibold text-text-primary">{name}</h2>
      {context && <span className="text-sm text-text-secondary">{context}</span>}
    </>
  );
  if (collapsed) {
    return (
      <li className="relative">
        {marker}
        <details aria-labelledby={`${id}-title`} className="group">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-baseline gap-x-2 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-focus lg:min-h-0">
            {heading}
            <span className="text-sm font-medium text-action-ink group-open:hidden">Ver</span>
          </summary>
          <div className="mt-3">{children}</div>
        </details>
      </li>
    );
  }
  return (
    <li className="relative">
      {marker}
      <section aria-labelledby={`${id}-title`}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2">{heading}</div>
          {aside}
        </div>
        {children}
      </section>
    </li>
  );
}

/**
 * Página de una cita como línea Antes · Reunión · Después. Si la cita ya pasó manda «Después»: los pasos por decidir
 * (con «¿Cómo terminó?» si falta), luego la nota de la reunión resumida y al final la descripción plegada. Si aún no
 * pasa manda «Antes». La próxima sesión que propone la IA va a la derecha en escritorio y bajo «Después» en móvil.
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

  // Los pasos por decidir incluyen la próxima sesión (va en su tarjeta, pero también es algo por decidir).
  const steps = suggestions.pending.length;
  // Sin saber cuántas notas hay (cargando o error) no se esconde «Sugerir pasos».
  const hasNotes = notesInfo === null || notesInfo.count > 0;
  // Con una sola fuente se nombra («nota de Granola»); con varias, solo el número.
  const single = notesInfo && notesInfo.count > 0 && notesInfo.sources.length === 1 ? NOTE_SOURCE_INFO[notesInfo.sources[0]].label : null;
  const sourceName = single ? (notesInfo!.sources[0] === "MANUAL" ? "escrita" : `de ${single}`) : null;
  const meetingContext =
    notesInfo === null ? null : notesInfo.count === 0 ? "sin notas" : sourceName ? `${notesInfo.count === 1 ? "nota" : `${notesInfo.count} notas`} ${sourceName}` : `${notesInfo.count} notas`;
  const sourceLabel = sourceName ? `${notesInfo!.count === 1 ? "la nota" : "las notas"} ${sourceName}` : null;
  // Cabecera y cuerpo comparten columna; con próxima sesión la columna se ensancha para la tarjeta de la derecha.
  const container = `mx-auto w-full px-4 sm:px-6 ${suggestions.nextSessions.length > 0 ? "max-w-6xl" : "max-w-4xl"}`;
  // En una cita futura «Después» aparece en cuanto hay algo que mostrar: pasos, la IA trabajando o su error.
  const afterHasContent = (suggestions.items?.length ?? 0) > 0 || suggestions.busy === "generate" || suggestions.watching || Boolean(suggestions.failure);

  const resultPrompt = pending ? (
    <div role="group" aria-label="Resultado de la cita" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-warning-soft px-4 py-3">
      <p className="text-sm font-medium text-text-primary">Esta cita ya pasó. ¿Cómo terminó?</p>
      <div className="flex flex-wrap gap-2">
        {statusActions
          .filter((action) => action.key === "complete" || action.key === "no_show")
          .map((action) => (
            <Button
              key={action.key}
              size="sm"
              variant="secondary"
              onClick={() => {
                // El aviso desaparece al guardarse el resultado: el foco pasa a los datos de la cita, donde cambia el estado.
                document.getElementById("appointment-info")?.focus();
                runStatus(action);
              }}
            >
              {action.label}
            </Button>
          ))}
      </div>
    </div>
  ) : null;

  const after = appointment && (
    <Phase
      key="after"
      id="phase-after"
      name="Después"
      active={!upcoming}
      context={suggestions.items === null ? null : suggestions.loadError ? "no se pudieron cargar" : steps > 0 ? `${steps} ${steps === 1 ? "paso por decidir" : "pasos por decidir"}` : "sin pasos por decidir"}
    >
      <NextSteps state={suggestions} sourceLabel={sourceLabel} resultPrompt={resultPrompt} hasNotes={hasNotes} />
      <DecidedSummary state={suggestions} />
      <div className="mt-4 lg:hidden">
        <NextSessionCard state={suggestions} headingId="next-session-title-mobile" />
      </div>
    </Phase>
  );

  const meeting = appointment && (
    <Phase key="meeting" id="phase-meeting" name="Reunión" done={!upcoming && (notesInfo?.count ?? 0) > 0} context={meetingContext}>
      <AppointmentMeetingPanel appointmentId={appointment.id} upcoming={upcoming} appointmentStart={appointment.startTime} onNotesCount={setNotesInfo} />
    </Phase>
  );

  const description = appointment?.notes ? <KbMarkdown content={appointment.notes} allowImages={false} className="kb-compact" /> : null;
  const before = appointment && (upcoming || description) && (
    <Phase key="before" id="phase-before" name="Antes" active={upcoming} collapsed={!upcoming} context={upcoming ? "preparación" : "descripción"}>
      <div className="space-y-3 rounded-surface border border-line bg-surface-elevated p-4">
        {description ?? <p className="text-sm text-text-secondary">Sin descripción. Puedes agregarla en «Más» › Editar o reprogramar.</p>}
        {upcoming && (
          <button
            type="button"
            onClick={() => requestAppointmentAction("write")}
            className="crm-press -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-semibold text-action-ink outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus lg:min-h-9"
          >
            <HugeiconsIcon icon={NoteAddIcon} size={16} aria-hidden="true" />
            Escribir nota de preparación
          </button>
        )}
      </div>
    </Phase>
  );

  // Antes de la reunión manda «Antes»; «Después» aparece solo si ya hay pasos sugeridos. Después de la reunión manda «Después».
  const phases = upcoming ? [before, meeting, afterHasContent ? after : null] : [after, meeting, before];

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {state === "ready" && appointment && (
        <AppointmentHeader
          appointmentId={appointment.id}
          title={title}
          status={appointment.status}
          needsResult={pending}
          canJoin={upcoming}
          when={`${day(appointment.startTime)} · ${clock(appointment.startTime)} – ${clock(appointment.endTime)}`}
          person={
            appointment.contact
              ? { name: `${appointment.contact.firstName} ${appointment.contact.lastName ?? ""}`.trim(), href: `/contacts/${appointment.contact.id}` }
              : { name: appointment.guestName }
          }
          deal={appointment.deal ? { title: appointment.deal.title, href: `/pipeline/${appointment.deal.id}` } : null}
          details={{ typeName: appointment.appointmentType?.name ?? null, location: appointment.appointmentType?.location ?? null, email: appointment.guestEmail || null, phone: appointment.guestPhone }}
          appointmentActions={menuActions}
          container={container}
        />
      )}

      <div className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {state === "loading" && (
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
            <Skeleton shape="rows" count={3} label="Cargando la cita" />
          </div>
        )}
        {state === "missing" && (
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
            <EmptyState title="Cita no encontrada" body="Puede que se haya eliminado o que no pertenezca a esta organización." />
          </div>
        )}
        {state === "error" && (
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
            <ErrorState title="No se pudo cargar la cita" onRetry={() => setAttempt((n) => n + 1)} />
          </div>
        )}

        {state === "ready" && appointment && (
          // pb-24: el asistente flotante no tapa lo último de la página.
          // Sin próxima sesión no hay columna derecha: el riel no deja un hueco vacío al lado.
          <div className={`${container} grid gap-8 pb-24 pt-6 ${suggestions.nextSessions.length > 0 ? "lg:grid-cols-[minmax(0,1fr)_17rem]" : ""}`}>
            {/* El riel: una línea fina que une las tres fases. */}
            <ol className="relative ml-2.5 space-y-8 border-l border-line pl-6">{phases}</ol>
            {suggestions.nextSessions.length > 0 && (
              <aside aria-label="Próxima sesión" className="hidden lg:block">
                <div className="sticky top-0">
                  <NextSessionCard state={suggestions} />
                </div>
              </aside>
            )}
          </div>
        )}
      </div>

      {appointment && (
        <ManualAppointmentDialog open={editing} appointment={appointment} onClose={() => setEditing(false)} onCreated={reload} />
      )}
    </main>
  );
}
