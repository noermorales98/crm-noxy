"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { NoteAddIcon, PencilEdit01Icon, Video01Icon } from "@hugeicons/core-free-icons";
import { buttonClass, Chip, type ChipTone } from "@/src/components/ui";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { linkHost, meetingLink } from "@/src/lib/appointment-detail";

// En móvil cada enlace ocupa 44 px de alto para el dedo; en escritorio es texto en línea.
const LINK = "inline-flex min-h-11 max-w-full items-center break-words font-medium text-action-ink outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-focus lg:inline lg:min-h-0";
// Acciones de la tarjeta: texto con icono, como enlaces de acción, una por fila.
const ACTION =
  "crm-press -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-control px-2 text-left text-sm font-medium text-action-ink outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus lg:min-h-9";

const STATUS_TONES: Record<string, ChipTone> = { CONFIRMED: "neutral", COMPLETED: "done", CANCELLED: "late", NO_SHOW: "warn" };
const STATUS_LABELS: Record<string, string> = { CONFIRMED: "Confirmada", COMPLETED: "Completada", CANCELLED: "Cancelada", NO_SHOW: "No asistió" };

/** Un dato: etiqueta pequeña encima y valor debajo, sin pastilla. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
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
  /** «Se hizo» / «No asistió», solo cuando falta el resultado. */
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
  const external = (href: string) => (href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {});

  return (
    <section aria-label="Datos de la cita" className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-5">
      {needsResult ? <Chip tone="warn">Falta registrar resultado</Chip> : <Chip tone={STATUS_TONES[status] ?? "neutral"}>{STATUS_LABELS[status] ?? status}</Chip>}

      <dl id="appointment-info" tabIndex={-1} className="mt-4 grid gap-3.5 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-focus sm:grid-cols-2 lg:grid-cols-1">
        <Field label="Con">{person.href ? <Link href={person.href} className={LINK}>{person.name}</Link> : person.name}</Field>
        {deal && (
          <Field label="Deal">
            <Link href={deal.href} className={LINK}>{deal.title}</Link>
          </Field>
        )}
        <Field label="Cuándo">
          <span className="block tabular-nums">{date}</span>
          <span className="block tabular-nums">{time}</span>
        </Field>
        {details.typeName && <Field label="Tipo">{details.typeName}</Field>}
        {details.location && (
          <Field label="Dónde">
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

      {(description || upcoming) && (
        <div className="mt-4 border-t border-line pt-3">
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
              <button key={action.key} type="button" className={buttonClass({ variant: "secondary", size: "sm" })} onClick={action.onSelect}>
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 space-y-0.5 border-t border-line pt-2">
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
      </div>
    </section>
  );
}
