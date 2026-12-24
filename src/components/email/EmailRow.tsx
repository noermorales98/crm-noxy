"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Attachment01Icon } from "@hugeicons/core-free-icons";
import { ActionMenu, Chip, type ActionMenuItem } from "@/src/components/ui";
import { rowDate } from "@/src/lib/email-compose";
import { Subject } from "./Subject";
import { formatWhen, isOverdueSend, sanitizeEmail, type EmailSummary } from "./types";

type EmailRowProps = {
  email: EmailSummary;
  selected: boolean;
  /** Solo tiene sentido con varias cuentas a la vez; con una se repetiría en cada fila. */
  showAccount: boolean;
  onOpen: () => void;
  actions: ActionMenuItem[];
  /** La lista es una sola parada de Tab: solo una fila la recibe; entre filas se va con las flechas. */
  tabStop: boolean;
  onFocus: () => void;
};

/** Quién, qué y un extracto. Lo no leído pesa más que lo leído, no solo por el punto. */
export function EmailRow({ email, selected, showAccount, onOpen, actions, tabStop, onFocus }: EmailRowProps) {
  const unread = !email.isRead && email.type === "RECEIVED";
  const who =
    email.type === "DRAFT"
      ? email.toAddress ? `Para: ${email.toLabel ?? sanitizeEmail(email.toAddress)}` : "Sin destinatario"
      : email.type === "SENT"
        ? `Para: ${email.toLabel ?? sanitizeEmail(email.toAddress)}`
        : email.fromName || sanitizeEmail(email.fromAddress);
  const detail = [showAccount && email.company.name, email.snippet].filter(Boolean).join(" · ");
  return (
    <li onFocus={onFocus} className={`group relative border-b border-line transition-colors ${selected ? "bg-nav-active" : "hover:bg-nav-hover"}`}>
      <button
        type="button"
        onClick={onOpen}
        tabIndex={tabStop ? 0 : -1}
        aria-current={selected ? "true" : undefined}
        data-email-row={email.id}
        className="block w-full py-3 pl-7 pr-14 text-left focus-visible:-outline-offset-2! lg:pr-4"
      >
        {unread && <span aria-hidden="true" className="absolute left-3 top-[1.125rem] size-2 rounded-full bg-action-primary" />}
        <span className="flex items-baseline justify-between gap-2">
          <span className={`min-w-0 truncate text-sm ${unread ? "font-semibold text-text-primary" : "text-text-secondary-strong"}`}>
            {unread && <span className="sr-only">Sin leer. </span>}
            {who}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-text-secondary lg:group-focus-within:invisible lg:group-hover:invisible">{rowDate(email.receivedAt)}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <span className={`min-w-0 flex-1 truncate text-sm text-text-primary ${unread ? "font-semibold" : ""}`}><Subject value={email.subject} /></span>
          {email.attachmentCount > 0 && (
            <span className="shrink-0 text-text-secondary">
              <HugeiconsIcon icon={Attachment01Icon} size={14} aria-hidden="true" />
              <span className="sr-only">Con adjuntos</span>
            </span>
          )}
        </span>
        {email.isPending && email.scheduledAt ? (
          <span className="mt-1 block">
            <Chip tone={isOverdueSend(email.scheduledAt) ? "late" : "info"}>
              {isOverdueSend(email.scheduledAt) ? "No se pudo enviar" : `Programado: ${formatWhen(email.scheduledAt)}`}
            </Chip>
          </span>
        ) : (
          detail && <span className="mt-0.5 block truncate text-xs text-text-secondary">{detail}</span>
        )}
      </button>
      {actions.length > 0 && (
        <div className="absolute right-1 top-1 lg:right-2 lg:opacity-0 lg:focus-within:opacity-100 lg:group-hover:opacity-100 lg:[&:has([aria-expanded=true])]:opacity-100">
          <ActionMenu portal tabIndex={tabStop ? undefined : -1} label={`Acciones: ${email.subject || "correo sin asunto"}`} items={actions} />
        </div>
      )}
    </li>
  );
}

/** Mismas tres líneas que una fila real, para que la lista no salte al llegar. */
export function EmailRowsSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Cargando correos</span>
      <ul aria-hidden="true">
        {[70, 45, 60, 50, 75, 40, 65].map((width, index) => (
          <li key={index} className="border-b border-line py-3 pl-7 pr-4">
            <div className="flex h-5 items-center justify-between">
              <span className="h-3 w-28 rounded-control bg-nav-active motion-safe:animate-pulse" />
              <span className="h-3 w-10 rounded-control bg-nav-active motion-safe:animate-pulse" />
            </div>
            <div className="mt-0.5 flex h-5 items-center">
              <span className="h-3 rounded-control bg-nav-active motion-safe:animate-pulse" style={{ width: `${width}%` }} />
            </div>
            <div className="mt-0.5 flex h-4 items-center">
              <span className="h-2.5 w-4/5 rounded-control bg-nav-active motion-safe:animate-pulse" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
