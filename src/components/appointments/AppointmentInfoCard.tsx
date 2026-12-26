"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, CheckmarkCircle01Icon, NoteAddIcon, PencilEdit01Icon, Video01Icon } from "@hugeicons/core-free-icons";
import { buttonClass, Chip, type ChipTone } from "@/src/components/ui";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { linkHost, meetingLink } from "@/src/lib/appointment-detail";

// Subrayado fino en reposo: en los temas neutros la tinta de acción es casi el color del texto, y así se ve que es un enlace.
// En móvil el área táctil mide 44 px, pero el margen negativo no separa las filas; en escritorio es texto en línea.
const LINK =
  "inline-flex min-h-11 -my-3 max-w-full items-center break-words font-medium text-action-ink underline decoration-[color-mix(in_srgb,currentColor_55%,transparent)] underline-offset-[3px] outline-none hover:decoration-current focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-focus lg:my-0 lg:inline lg:min-h-0";
// Acciones de la tarjeta: texto con icono, como enlaces de acción, una por fila.
const ACTION =
  "crm-press -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-control px-2 text-left text-sm font-medium text-action-ink outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus lg:min-h-10";

const STATUS_TONES: Record<string, ChipTone> = { CONFIRMED: "neutral", COMPLETED: "done", CANCELLED: "late", NO_SHOW: "warn" };
const STATUS_LABELS: Record<string, string> = { CONFIRMED: "Confirmada", COMPLETED: "Completada", CANCELLED: "Cancelada", NO_SHOW: "No asistió" };

/** Un dato: etiqueta pequeña encima y valor debajo, sin pastilla. */
function Field({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="mt-0.5 text-sm leading-snug text-text-primary">{children}</dd>
    </div>
  );
}

type Props = {
  status: string;
  /** La cita ya terminó y nadie registró si se hizo: el estado se muestra como aviso y se pregunta cómo terminó. */
  needsResult: boolean;
  /** La cita está confirmada y aún no termina: un lugar que es enlace se ofrece para unirse y se puede preparar. */
  upcoming: boolean;
  date: string;
  time: string;
  person: { name: string; href?: string };
  deal: { title: string; href: string } | null;
  details: { typeName: string | null; location: string | null; email: string | null; phone: string | null };
  description: string | null;
  /** Falta el resultado: «Se hizo» / «No asistió», en el aviso. Ya lo tiene: el otro resultado o reabrir, tras «Cambiar resultado». */
  resultActions: { key: string; label: string; onSelect: () => void }[];
  onEdit: () => void;
  onWritePrep: () => void;
};

/**
 * Columna de datos de la cita: el estado, quién, de qué deal, cuándo, tipo, dónde y contacto, la descripción y las
 * acciones de la cita misma («¿Cómo terminó?» si falta, «Editar o reprogramar», y en una cita futura la preparación).
 */
export default function AppointmentInfoCard({ status, needsResult, upcoming, date, time, person, deal, details, description, resultActions, onEdit, onWritePrep }: Props) {
  const link = details.location ? meetingLink(details.location) : null;
  // En móvil se ven el estado, con quién y cuándo; el resto, con «Ver todos los datos». En escritorio, siempre todo.
  const [all, setAll] = useState(false);
  const [changing, setChanging] = useState(false);
  const extra = all ? "" : "max-lg:hidden";
  const hasExtra = Boolean(deal || details.typeName || details.email || details.phone || description || (details.location && !upcoming));
  const external = (href: string) => (href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {});

  return (
    <section aria-label="Datos de la cita" className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-5">
      {needsResult ? <Chip tone="warn">Falta registrar resultado</Chip> : <Chip tone={STATUS_TONES[status] ?? "neutral"}>{STATUS_LABELS[status] ?? status}</Chip>}

      <dl id="appointment-info" tabIndex={-1} className="mt-4 grid gap-3 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-focus sm:grid-cols-2 lg:grid-cols-1">
        <Field label="Con">{person.href ? <Link href={person.href} className={LINK}>{person.name}</Link> : person.name}</Field>
        {deal && (
          <Field label="Deal" className={extra}>
            <Link href={deal.href} className={LINK}>{deal.title}</Link>
          </Field>
        )}
        <Field label="Cuándo">
          <span className="block tabular-nums">{date}</span>
          <span className="block tabular-nums">{time}</span>
        </Field>
        {details.typeName && <Field label="Tipo" className={extra}>{details.typeName}</Field>}
        {details.location && (
          // Antes de la reunión «Unirse» se ve también en móvil.
          <Field label="Dónde" className={upcoming ? "" : extra}>
            {/* Un lugar que es un enlace se abre con su dominio a la vista; solo una cita que no ha terminado dice «Unirse». */}
            {link ? (
              <a href={link} {...external(link)} className={`${LINK} inline-flex items-center gap-1`}>
                <HugeiconsIcon icon={Video01Icon} size={14} aria-hidden="true" />
                {upcoming ? `Unirse · ${linkHost(link)}` : linkHost(link)}
              </a>
            ) : (
              details.location
            )}
          </Field>
        )}
        {details.email && (
          <Field label="Correo" className={extra}>
            <a href={`mailto:${details.email}`} className={LINK}>{details.email}</a>
          </Field>
        )}
        {details.phone && (
          <Field label="Teléfono" className={extra}>
            <a href={`tel:${details.phone}`} className={`${LINK} tabular-nums`}>{details.phone}</a>
          </Field>
        )}
      </dl>

      {hasExtra && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className={`${buttonClass({ variant: "link", size: "xs" })} -ml-2.5 mt-1 lg:hidden`}>
          {all ? "Ver menos datos" : "Ver todos los datos"}
          <HugeiconsIcon icon={ArrowDown01Icon} size={12} aria-hidden="true" className={all ? "rotate-180" : ""} />
        </button>
      )}

      {(description || upcoming) && (
        <div className={`mt-4 border-t border-line pt-3 ${upcoming ? "" : extra}`}>
          <h2 className="text-xs text-text-secondary">Descripción</h2>
          {description ? (
            <div className="mt-1 max-h-48 overflow-y-auto">
              <KbMarkdown content={description} allowImages={false} className="kb-compact" />
            </div>
          ) : (
            <p className="mt-1 text-sm text-text-secondary">Sin descripción. Agrégala en «Editar o reprogramar».</p>
          )}
        </div>
      )}

      {needsResult && resultActions.length > 0 && (
        <div role="group" aria-label="Resultado de la cita" className="mt-4 rounded-control bg-warning-soft p-3">
          <p className="text-sm font-medium text-text-primary">Esta cita ya pasó. ¿Cómo terminó?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {resultActions.map((action) => (
              <button key={action.key} type="button" className={buttonClass({ variant: "outline", size: "xs" })} onClick={action.onSelect}>
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 divide-y divide-line border-t border-line">
        {upcoming && (
          <button type="button" className={ACTION} onClick={onWritePrep}>
            <HugeiconsIcon icon={NoteAddIcon} size={16} aria-hidden="true" />
            Escribir nota de preparación
          </button>
        )}
        <button type="button" className={ACTION} onClick={onEdit}>
          <HugeiconsIcon icon={PencilEdit01Icon} size={16} aria-hidden="true" />
          Editar o reprogramar
        </button>
        {/* Una cita con resultado deja cambiarlo aquí mismo, sin abrir «Más». */}
        {!needsResult && resultActions.length > 0 && (
          <>
            <button type="button" className={ACTION} aria-expanded={changing} aria-controls={changing ? "appointment-result-change" : undefined} onClick={() => setChanging((v) => !v)}>
              <HugeiconsIcon icon={CheckmarkCircle01Icon} size={16} aria-hidden="true" />
              Cambiar resultado
            </button>
            {changing && (
              <div id="appointment-result-change" role="group" aria-label="Cambiar el resultado de la cita" className="flex flex-wrap gap-2 pb-1 pl-6">
                {resultActions.map((action) => (
                  <button key={action.key} type="button" className={buttonClass({ variant: "outline", size: "xs" })} onClick={() => (setChanging(false), action.onSelect())}>
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
