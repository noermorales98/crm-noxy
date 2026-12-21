"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiIdeaIcon,
  AiMagicIcon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Copy01Icon,
  MoreHorizontalIcon,
  Notion01Icon,
  NoteAddIcon,
  ReloadIcon,
  Unlink01Icon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import { useAiPageContext } from "@/src/components/ai/AskAiButton";
import { buttonClass, Chip, type ChipTone } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { useAi } from "@/src/hooks/useAi";
import { suggestedQuestions } from "@/src/lib/ai-ask";
import { linkHost, meetingLink } from "@/src/lib/appointment-detail";
import { DEFAULT_MODEL_TARGET, readSuggestionModel, storeSuggestionModel, type SuggestionModelOption } from "@/src/lib/suggestion-model";
import { onAppointmentBusy, onLinkedGranola, requestAppointmentAction, type AppointmentAction, type LinkedGranola } from "@/src/lib/appointment-actions";

// Los disparadores de menú usan la gramática única de botón del CRM (DESIGN.md › Buttons).
const SECONDARY = buttonClass({ variant: "secondary" });
const PRIMARY = buttonClass({ variant: "primary" });
const ITEM = "flex w-full min-h-11 items-start gap-3 px-3 py-2.5 text-left outline-none transition-colors hover:bg-nav-hover focus-visible:bg-nav-hover disabled:opacity-50 lg:min-h-0!";
// En móvil cada enlace de los datos ocupa 44 px de alto para el dedo; en escritorio es texto en línea.
const LINK = "inline-flex min-h-11 max-w-full items-center font-medium text-action-ink outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-focus lg:inline lg:min-h-0";

const STATUS_TONES: Record<string, ChipTone> = { CONFIRMED: "neutral", COMPLETED: "done", CANCELLED: "late", NO_SHOW: "warn" };
const STATUS_LABELS: Record<string, string> = { CONFIRMED: "Confirmada", COMPLETED: "Completada", CANCELLED: "Cancelada", NO_SHOW: "No asistió" };

/** Acción de la cita para «Más» (editar, cambiar estado, eliminar). `danger` la pinta en rojo. */
export type AppointmentMenuAction = { key: string; icon: typeof NoteAddIcon; title: string; hint?: string; danger?: boolean; onSelect: () => void };

type Props = {
  appointmentId: string;
  title: string;
  status: string;
  /** La cita ya terminó y nadie registró si se hizo: el estado se muestra como aviso. */
  needsResult?: boolean;
  /** La cita está confirmada y aún no termina: un lugar que es enlace se ofrece para unirse. */
  canJoin?: boolean;
  when: string;
  person: { name: string; href?: string };
  deal?: { title: string; href: string } | null;
  details: { typeName: string | null; location: string | null; email: string | null; phone: string | null };
  /** Acciones sobre la cita misma; van primero en «Más», bajo «Cita». */
  appointmentActions?: AppointmentMenuAction[];
  /** Contenedor de la página: cabecera y cuerpo comparten columna (mismos bordes izquierdo y derecho). */
  container: string;
};

/** Menú desplegable: se cierra al hacer clic fuera, con Escape o al elegir una opción. */
function Menu({ label, trigger, triggerClass = SECONDARY, panelClass = "", title = label, align = "right", children }: { label: string; trigger: ReactNode; triggerClass?: string; panelClass?: string; title?: string; align?: "left" | "right"; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerId = useId();
  // Al elegir, el foco vuelve al botón antes de que la opción se desmonte: si la opción abre un diálogo,
  // el diálogo lo toma como origen y al cerrarse devuelve el foco aquí, no al inicio de la página.
  const closeAndRefocus = () => {
    document.getElementById(triggerId)?.focus();
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button id={triggerId} type="button" className={triggerClass} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={title} onClick={() => setOpen((v) => !v)}>
        {trigger}
      </button>
      {open && (
        <div role="menu" className={`crm-floating-menu absolute ${align === "left" ? "left-0 lg:left-auto lg:right-0" : "right-0"} top-full z-50 mt-1 max-h-[70vh] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-surface border border-line bg-surface-elevated py-1 ${panelClass}`}>
          {children(closeAndRefocus)}
        </div>
      )}
    </div>
  );
}

function GroupLabel({ children }: { children: string }) {
  return <p className="px-3 pb-1 pt-2.5 text-xs font-semibold text-text-secondary">{children}</p>;
}

function Item({ icon, title, hint, onClick, disabled, danger }: { icon: typeof NoteAddIcon; title: string; hint?: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" role="menuitem" className={ITEM} onClick={onClick} disabled={disabled}>
      <HugeiconsIcon icon={icon} size={16} aria-hidden="true" className={`mt-0.5 shrink-0 ${danger ? "text-danger" : "text-text-secondary-strong"}`} />
      <span className="min-w-0">
        <span className={`block text-sm font-medium ${danger ? "text-danger" : "text-text-primary"}`}>{title}</span>
        {hint && <span className="mt-0.5 block text-xs leading-snug text-text-secondary">{hint}</span>}
      </span>
    </button>
  );
}

/** Un dato de la cita: etiqueta pequeña y valor, sin pastilla. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 lg:items-baseline">
      <dt className="shrink-0 text-xs text-text-secondary">{label}</dt>
      <dd className="min-w-0 text-sm text-text-primary lg:truncate">{children}</dd>
    </div>
  );
}

/**
 * Cabecera de la cita: volver a «Citas agendadas», el título con su estado y, debajo, los datos como etiqueta y valor.
 * A la derecha una sola acción principal, «Sugerir pasos» (con elección de modelo), y «Más» con todo lo demás: la cita
 * (editar, estado, eliminar, con lo destructivo al final y en rojo), las notas, preguntar a la IA y copiar el enlace.
 * Las acciones de notas y sugerencias se le piden a su panel por el bus de acciones.
 */
export default function AppointmentHeader({ appointmentId, title, status, needsResult = false, canJoin = false, when, person, deal, details, appointmentActions = [], container }: Props) {
  const { addToast } = useToast();
  const { ask, open: openAssistant } = useAi();
  useAiPageContext({ page: "appointment", id: appointmentId, label: title });
  const [busy, setBusy] = useState<Partial<Record<AppointmentAction, boolean>>>({});
  const [linked, setLinked] = useState<LinkedGranola[]>([]);
  useEffect(() => onAppointmentBusy((action, value) => setBusy((b) => ({ ...b, [action]: value }))), []);
  useEffect(() => onLinkedGranola(setLinked), []);

  // Modelos para «Sugerir pasos». Si el último elegido ya no existe (se ocultó o se retiró), se vuelve al predeterminado.
  const [models, setModels] = useState<SuggestionModelOption[]>([]);
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai/models")
      .then((res) => (res.ok ? res.json() : []))
      .then((list: SuggestionModelOption[]) => {
        if (cancelled || !Array.isArray(list)) return;
        // Solo los que se pueden usar: los que no tienen clave no se listan.
        const usable = list.filter((m) => m.configured);
        setModels(usable);
        const stored = readSuggestionModel();
        if (stored && !usable.some((m) => m.id === stored)) storeSuggestionModel("");
        setChosen(usable.some((m) => m.id === stored) ? stored : "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const generateWith = (modelId: string) => {
    setChosen(modelId);
    requestAppointmentAction("generate", modelId || DEFAULT_MODEL_TARGET);
  };
  const groups = Array.from(new Set(models.map((m) => m.group)));

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      addToast("Enlace copiado.", "success");
    } catch {
      addToast("No se pudo copiar el enlace.", "error");
    }
  };

  const link = details.location ? meetingLink(details.location) : null;
  const external = (href: string) => (href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {});

  return (
    <header className="crm-safe-top shrink-0 border-b border-line bg-surface-elevated">
      <div className={`${container} flex flex-col gap-3 pb-4 pt-3 lg:flex-row lg:items-start lg:gap-6`}>
        <div className="min-w-0 flex-1">
          <Link
            href="/appointments"
            className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-sm text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:min-h-8"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={14} aria-hidden="true" />
            Citas agendadas
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="min-w-0 text-2xl! font-semibold leading-tight tracking-tight text-text-primary">{title}</h1>
            {needsResult ? <Chip tone="warn">Falta registrar resultado</Chip> : <Chip tone={STATUS_TONES[status] ?? "neutral"}>{STATUS_LABELS[status] ?? status}</Chip>}
          </div>
          <dl id="appointment-info" tabIndex={-1} aria-label="Datos de la cita" className="mt-2.5 flex flex-col gap-x-5 lg:flex-row lg:flex-wrap lg:gap-y-1.5 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-focus">
            <Field label="Con">{person.href ? <Link href={person.href} className={LINK}>{person.name}</Link> : person.name}</Field>
            {deal && (
              <Field label="Deal">
                <Link href={deal.href} className={LINK}>{deal.title}</Link>
              </Field>
            )}
            <Field label="Cuándo">
              <span className="tabular-nums">{when}</span>
            </Field>
            {details.typeName && <Field label="Tipo">{details.typeName}</Field>}
            {details.location && (
              <Field label="Dónde">
                {/* Un lugar que es un enlace se abre con su dominio a la vista; solo una cita confirmada que no ha terminado dice «Unirse». */}
                {link ? (
                  <a href={link} {...external(link)} className={`${LINK} inline-flex items-center gap-1`}>
                    <HugeiconsIcon icon={Video01Icon} size={14} aria-hidden="true" />
                    {canJoin ? `Unirse · ${linkHost(link)}` : linkHost(link)}
                  </a>
                ) : (
                  details.location
                )}
              </Field>
            )}
            {details.email && (
              <Field label="Correo">
                <a href={`mailto:${details.email}`} className={LINK}>{details.email}</a>
              </Field>
            )}
            {details.phone && (
              <Field label="Teléfono">
                <a href={`tel:${details.phone}`} className={`${LINK} tabular-nums`}>{details.phone}</a>
              </Field>
            )}
          </dl>
        </div>

        <div className="flex w-full shrink-0 items-center justify-between gap-2 lg:w-auto lg:justify-start lg:pt-12">
          <Menu
            label={busy.generate ? "Leyendo las notas…" : "Sugerir pasos"}
            title="La IA lee las notas y propone tareas, citas y contactos. Elige con qué modelo."
            triggerClass={PRIMARY}
            panelClass="max-h-[26rem]"
            align="left"
            trigger={
              <>
                <HugeiconsIcon icon={AiIdeaIcon} size={16} aria-hidden="true" className={busy.generate ? "animate-spin motion-reduce:animate-none" : undefined} />
                {busy.generate ? "Leyendo…" : "Sugerir pasos"}
                <HugeiconsIcon icon={ArrowDown01Icon} size={12} aria-hidden="true" />
              </>
            }
          >
            {(close) => (
              <>
                <GroupLabel>Modelo de IA</GroupLabel>
                <Item
                  icon={AiIdeaIcon}
                  title={chosen === "" ? "Predeterminado · último usado" : "Predeterminado"}
                  hint="El que está en Ajustes › Modelos de IA."
                  disabled={Boolean(busy.generate)}
                  onClick={() => (close(), generateWith(""))}
                />
                {groups.map((group) => (
                  <div key={group}>
                    <GroupLabel>{group}</GroupLabel>
                    {models
                      .filter((m) => m.group === group)
                      .map((m) => (
                        <Item
                          key={m.id}
                          icon={AiIdeaIcon}
                          title={`${m.name}${chosen === m.id ? " · último usado" : ""}`}
                          hint={m.tags?.join(" · ")}
                          disabled={Boolean(busy.generate)}
                          onClick={() => (close(), generateWith(m.id))}
                        />
                      ))}
                  </div>
                ))}
              </>
            )}
          </Menu>

          <Menu
            label="Más acciones"
            trigger={
              <>
                <HugeiconsIcon icon={MoreHorizontalIcon} size={16} aria-hidden="true" />
                Más
              </>
            }
          >
            {(close) => (
              <>
                {appointmentActions.length > 0 && <GroupLabel>Cita</GroupLabel>}
                {appointmentActions.map((action) => (
                  <Item key={action.key} icon={action.icon} title={action.title} hint={action.hint} danger={action.danger} onClick={() => (close(), action.onSelect())} />
                ))}
                <GroupLabel>Notas de la reunión</GroupLabel>
                <Item icon={NoteAddIcon} title="Escribir una nota" hint="Redacta tú la nota en markdown. Queda guardada en esta cita." onClick={() => (close(), requestAppointmentAction("write"))} />
                <Item icon={Notion01Icon} title="Importar de Notion" hint="Trae una página compartida con la integración; importarla otra vez la actualiza." onClick={() => (close(), requestAppointmentAction("notion"))} disabled={Boolean(busy.notion)} />
                <Item icon={ReloadIcon} title={busy.sync ? "Sincronizando Granola…" : "Sincronizar Granola"} hint="Vincula las sesiones nuevas que coincidan con el horario e invitados." onClick={() => (close(), requestAppointmentAction("sync"))} disabled={Boolean(busy.sync)} />
                {linked.map((note) => (
                  <Item
                    key={note.id}
                    icon={Unlink01Icon}
                    title={`Desvincular «${note.title?.trim() || "sesión de Granola"}»`}
                    hint="La nota deja de mostrarse en esta cita y queda como «sin asignar»."
                    onClick={() => (close(), requestAppointmentAction("unlink", note.id))}
                  />
                ))}
                <GroupLabel>Preguntar a la IA</GroupLabel>
                {suggestedQuestions("appointment").map((q) => (
                  <Item key={q} icon={AiMagicIcon} title={q} onClick={() => (close(), ask(q))} />
                ))}
                <Item icon={AiMagicIcon} title="Escribir mi propia pregunta…" onClick={() => (close(), openAssistant())} />
                <div className="my-1 border-t border-line" />
                <Item icon={Copy01Icon} title="Copiar enlace de la cita" onClick={() => (close(), void copyLink())} />
              </>
            )}
          </Menu>
        </div>
      </div>
    </header>
  );
}
