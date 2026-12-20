"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Cancel01Icon, CheckmarkCircle01Icon, Delete02Icon, PencilEdit01Icon, Undo02Icon, UserRemove01Icon } from "@hugeicons/core-free-icons";
import AppointmentInfoPills from "@/src/components/appointments/AppointmentInfoPills";
import AppointmentNavbar, { type AppointmentMenuAction } from "@/src/components/appointments/AppointmentNavbar";
import { useAppointmentStatus } from "@/src/components/appointments/useAppointmentStatus";
import { ManualAppointmentDialog } from "@/src/components/ManualAppointmentDialog";
import { needsResult, statusActionsFor, type StatusAction } from "@/src/lib/appointment-groups";
import { AppointmentMeetingPanel } from "@/src/components/AppointmentMeetingPanel";
import { AppointmentSuggestions } from "@/src/components/AppointmentSuggestions";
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
 * Página de una cita: una barra baja con título, persona, fecha y acciones, pastillas con los datos y, como centro, las notas de la reunión
 * (Granola, Notion o escritas a mano). Las sugerencias de la IA van al lado.
 */
export default function AppointmentPage() {
  const { id } = useParams<{ id: string }>();
  const { setConfig, resetState } = useHeader();
  const [appointment, setAppointment] = useState<Detail | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const loadedId = useRef<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [suggestionCount, setSuggestionCount] = useState(0);
  const router = useRouter();
  // Recargar tras un cambio no vuelve a mostrar el esqueleto: la cita se queda a la vista mientras llega la nueva.
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const { setStatus, cancel, remove } = useAppointmentStatus(reload);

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

  // La barra de la cita lleva el título y el botón de volver: la barra general de la hoja no se repite.
  useEffect(() => {
    setConfig({ title, backHref: "/appointments", pageHeader: true });
    return () => setConfig({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* La barra va fuera del cuerpo: ocupa todo el ancho y no se desplaza con las notas. */}
      {state === "ready" && appointment && (
        <AppointmentNavbar appointmentId={appointment.id} title={title} appointmentActions={menuActions} />
      )}
      {/* Cuerpo: las notas a la izquierda y, en pantallas anchas, las sugerencias como un sidebar pegado a la derecha; cada lado se desplaza solo. */}
      <div className="crm-mobile-bottom-clearance flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden lg:flex-row lg:overflow-hidden">
      <div className="min-w-0 flex-1 lg:overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 pb-8 sm:px-6">
        {state === "loading" && (
          <div className="py-6">
            <Skeleton shape="rows" count={3} label="Cargando la cita" />
          </div>
        )}
        {state === "missing" && (
          <div className="py-6">
            <EmptyState title="Cita no encontrada" body="Puede que se haya eliminado o que no pertenezca a esta organización." />
          </div>
        )}
        {state === "error" && (
          <div className="py-6">
            <ErrorState title="No se pudo cargar la cita" onRetry={() => setAttempt((n) => n + 1)} />
          </div>
        )}

        {state === "ready" && appointment && (
          <>
            <div className="pt-4">
              <AppointmentInfoPills
                status={appointment.status}
                needsResult={pending}
                canJoin={upcoming}
                date={day(appointment.startTime)}
                time={`${clock(appointment.startTime)} – ${clock(appointment.endTime)}`}
                person={
                  appointment.contact
                    ? { name: `${appointment.contact.firstName} ${appointment.contact.lastName ?? ""}`.trim(), href: `/contacts/${appointment.contact.id}` }
                    : { name: appointment.guestName }
                }
                deal={appointment.deal ? { title: appointment.deal.title, href: `/pipeline/${appointment.deal.id}` } : null}
                details={{ typeName: appointment.appointmentType?.name ?? null, location: appointment.appointmentType?.location ?? null, email: appointment.guestEmail || null, phone: appointment.guestPhone }}
              />
            </div>

            {pending && (
              <div role="group" aria-label="Resultado de la cita" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-sm text-text-secondary-strong">Esta cita ya pasó. ¿Cómo terminó?</p>
                <div className="flex flex-wrap gap-2">
                  {statusActions
                    .filter((action) => action.key === "complete" || action.key === "no_show")
                    .map((action) => (
                      <Button
                        key={action.key}
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          // El aviso desaparece al guardarse el resultado: el foco pasa a las pastillas, donde cambia el estado.
                          document.getElementById("appointment-info")?.focus();
                          runStatus(action);
                        }}
                      >
                        {action.label}
                      </Button>
                    ))}
                </div>
              </div>
            )}

            {/* En móvil las sugerencias quedan bajo notas que pueden ser larguísimas: un salto las deja a la vista. */}
            {suggestionCount > 0 && (
              <a
                href="#suggestions"
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-action-ink hover:underline lg:hidden"
              >
                {suggestionCount === 1 ? "1 sugerencia de la IA por revisar" : `${suggestionCount} sugerencias de la IA por revisar`}
                <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden="true" />
              </a>
            )}

            {appointment.notes && (
              <section aria-labelledby="appointment-description" className="mt-4">
                <h2 id="appointment-description" className="mb-1.5 text-xs font-semibold text-text-secondary">Descripción</h2>
                <div className="rounded-surface bg-surface-elevated p-4">
                  <KbMarkdown content={appointment.notes} allowImages={false} className="kb-compact" />
                </div>
              </section>
            )}

            <div className="mt-4">
              <AppointmentMeetingPanel appointmentId={appointment.id} upcoming={upcoming} appointmentStart={appointment.startTime} />
            </div>
          </>
        )}
      </div>
      </div>
      {state === "ready" && appointment && (
        <aside id="suggestions" aria-label="Sugerencias" className="shrink-0 scroll-mt-4 border-t border-line bg-surface-elevated lg:w-[22rem] lg:overflow-y-auto lg:border-l lg:border-t-0">
          <AppointmentSuggestions appointmentId={appointment.id} onPendingCount={setSuggestionCount} />
        </aside>
      )}
      </div>

      {appointment && (
        <ManualAppointmentDialog open={editing} appointment={appointment} onClose={() => setEditing(false)} onCreated={reload} />
      )}
    </main>
  );
}
