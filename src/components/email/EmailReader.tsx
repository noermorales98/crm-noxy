"use client";

import { useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Archive01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Cancel01Icon,
  Clock01Icon,
  Delete01Icon,
  Download01Icon,
  FileAttachmentIcon,
  InboxIcon,
  MailReplyIcon,
  PencilEdit01Icon,
} from "@hugeicons/core-free-icons";
import EmailFrame from "@/src/components/EmailFrame";
import { ActionMenu, Button, EmptyState, ErrorState, iconButtonClass, type ActionMenuItem } from "@/src/components/ui";
import { Subject } from "./Subject";
import { formatFileSize, formatWhen, isOverdueSend, isPendingSend, sanitizeEmail, type EmailDetail } from "./types";

const BACK = "flex size-11 min-w-11! shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary lg:hidden";

/** Los enlaces abren otra pestaña. En Spam, sin imágenes remotas: cargarlas avisa a quien lo mandó de que se abrió. */
export function mailDocument(html: string, blockRemote = false): string {
  const head = `<base target="_blank">${blockRemote ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">` : ""}`;
  // En Spam la política va delante de todo el documento: así ninguna etiqueta anterior se le adelanta.
  if (blockRemote) return `<!doctype html><head>${head}</head>${html}`;
  if (/<head[\s>]/i.test(html)) return html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}${head}`);
  return `<head>${head}</head>${html}`;
}

function BackButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} className={BACK} title="Volver a la lista" aria-label="Volver a la lista">
      <HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden="true" />
    </button>
  );
}

export function EmailReaderSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col" role="status" aria-busy="true">
      <span className="sr-only">Abriendo correo</span>
      <div className="flex min-h-14 items-center gap-2 border-b border-line bg-surface-elevated px-1 lg:min-h-24 lg:px-6">
        <BackButton onClose={onClose} />
        <div className="flex-1">
          <div className="h-4 w-3/5 rounded-control bg-nav-active motion-safe:animate-pulse" />
          <div className="mt-2.5 h-3 w-2/5 rounded-control bg-nav-active motion-safe:animate-pulse" />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 lg:p-6">
        {[90, 100, 75, 95, 60].map((width, index) => (
          <div key={index} className="h-3 rounded-control bg-nav-active motion-safe:animate-pulse" style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  );
}

export function EmailReaderError({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line bg-surface-elevated px-1 lg:hidden">
        <BackButton onClose={onClose} />
      </div>
      <div className="flex flex-1 items-center justify-center">
        <ErrorState title="No se pudo abrir este correo" onRetry={onRetry} />
      </div>
    </div>
  );
}

type EmailReaderProps = {
  email: EmailDetail;
  onClose: () => void;
  onReply: () => void;
  /** Continuar un correo que ya enviaste. */
  onFollowUp: () => void;
  onEditDraft: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
  onCancelSchedule: () => void;
  /** Lo menos frecuente, ya filtrado para este correo. */
  menu: ActionMenuItem[];
  /** En móvil todo va en el menú: también archivar y eliminar. */
  compactMenu: ActionMenuItem[];
  /** Quién es esta persona en el CRM. */
  context?: ReactNode;
  /** Los demás correos de la conversación. */
  thread?: ReactNode;
  /** La respuesta que se está escribiendo: va debajo y el correo sigue a la vista. */
  composer?: ReactNode;
};

export function EmailReader({ email, onClose, onReply, onFollowUp, onEditDraft, onArchive, onRestore, onDelete, onCancelSchedule, menu, compactMenu, context, thread, composer }: EmailReaderProps) {
  const [showImages, setShowImages] = useState(false);
  const from = email.fromName ? `${email.fromName} <${sanitizeEmail(email.fromAddress)}>` : sanitizeEmail(email.fromAddress);
  const to = sanitizeEmail(email.toAddress, "sin destinatario");
  const isPending = isPendingSend(email);
  const blockImages = email.isSpam && !showImages;
  const canArchive = email.type !== "DRAFT" && !email.isArchived && !email.isSpam;
  const people = (
    <>
      <p className="break-words">De: {from}</p>
      <p className="break-words">Para: {to}</p>
      {email.ccAddress && <p className="break-words">CC: {email.ccAddress}</p>}
      <p>{formatWhen(email.receivedAt)} · {email.company.name}</p>
    </>
  );

  return (
    <article className="flex min-h-0 flex-1 flex-col" aria-labelledby="email-subject">
      <header className="flex shrink-0 items-start gap-1 border-b border-line bg-surface-elevated px-1 py-1 lg:gap-4 lg:px-6 lg:py-4 lg:max-xl:flex-col lg:max-xl:gap-2">
        <BackButton onClose={onClose} />
        <div className="min-w-0 flex-1 lg:max-xl:w-full">
          <h2 id="email-subject" className="hidden text-balance break-words text-lg font-semibold leading-snug text-text-primary lg:block"><Subject value={email.subject} /></h2>
          <div className="mt-1.5 hidden flex-col gap-0.5 text-xs text-text-secondary lg:flex">{people}</div>
          {/* Móvil: una fila que se despliega entera al tocarla. */}
          <details className="group lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <h2 className="block truncate text-sm font-semibold text-text-primary group-open:whitespace-normal group-open:break-words"><Subject value={email.subject} /></h2>
                <span className="block truncate text-xs text-text-secondary group-open:hidden">
                  {email.type === "RECEIVED" ? email.fromName || sanitizeEmail(email.fromAddress) : `Para: ${to}`} · {formatWhen(email.receivedAt)}
                </span>
              </span>
              <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden="true" className="shrink-0 text-text-secondary transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="flex flex-col gap-0.5 pb-2 text-xs text-text-secondary">{people}</div>
          </details>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {email.type === "DRAFT" && (
            <Button size="sm" onClick={onEditDraft}>
              <HugeiconsIcon icon={PencilEdit01Icon} size={14} aria-hidden="true" />
              <span>Editar<span className="max-sm:sr-only"> y enviar</span></span>
            </Button>
          )}
          {email.type === "RECEIVED" && !email.isSpam && (
            <Button size="sm" variant="secondary" onClick={onReply} disabled={Boolean(composer)} aria-label="Responder" title="Responder (R)" className="max-sm:px-3">
              <HugeiconsIcon icon={MailReplyIcon} size={14} aria-hidden="true" />
              <span className="max-sm:hidden">Responder</span>
            </Button>
          )}
          {email.type === "SENT" && !isPending && !email.isSpam && (
            <Button size="sm" variant="secondary" onClick={onFollowUp} disabled={Boolean(composer)} aria-label="Escribir seguimiento" title="Escribir seguimiento (R)" className="max-sm:px-3">
              <HugeiconsIcon icon={MailReplyIcon} size={14} aria-hidden="true" />
              <span className="max-sm:hidden">Escribir seguimiento</span>
            </Button>
          )}
          {canArchive && (
            <Button size="sm" variant="ghost" onClick={onArchive} title="Archivar (E)" className="max-lg:hidden">
              <HugeiconsIcon icon={Archive01Icon} size={14} aria-hidden="true" />
              Archivar
            </Button>
          )}
          {(email.isArchived || email.isSpam) && (
            <Button size="sm" variant="ghost" onClick={onRestore} className="max-lg:hidden">
              <HugeiconsIcon icon={InboxIcon} size={14} aria-hidden="true" />
              {email.isSpam ? "No es spam" : "Mover a Entrada"}
            </Button>
          )}
          <button type="button" onClick={onDelete} aria-label="Eliminar correo" title="Eliminar correo" className={iconButtonClass({ variant: "plain", tone: "danger", className: "max-lg:hidden" })}>
            <HugeiconsIcon icon={Delete01Icon} size={16} aria-hidden="true" />
          </button>
          {menu.length > 0 && (
            <div className="max-lg:hidden">
              <ActionMenu portal label="Más acciones" items={menu} />
            </div>
          )}
          <div className="lg:hidden">
            <ActionMenu portal label="Más acciones" items={compactMenu} />
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar correo" title="Cerrar correo" className={iconButtonClass({ variant: "plain", className: "max-lg:hidden" })}>
            <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      {context}

      <div className={`${composer ? "max-lg:pb-[66dvh]" : "crm-mobile-bottom-clearance"} flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 lg:p-6`}>
        {isPending && email.scheduledAt && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-surface border border-line bg-surface-elevated px-4 py-2 text-sm text-text-primary">
            <p className="flex items-center gap-2">
              <HugeiconsIcon icon={Clock01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary" />
              {isOverdueSend(email.scheduledAt)
                ? `No se pudo enviar el ${formatWhen(email.scheduledAt)}. Pásalo a borrador y vuelve a enviarlo.`
                : `Se enviará el ${formatWhen(email.scheduledAt)}.`}
            </p>
            <Button size="sm" variant="outline" onClick={onCancelSchedule}>
              {isOverdueSend(email.scheduledAt) ? "Pasar a borrador" : "Cancelar envío"}
            </Button>
          </div>
        )}
        {blockImages && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-surface border border-line bg-surface-elevated px-4 py-2 text-sm text-text-primary">
            <p>Las imágenes están bloqueadas para que no sepan que lo abriste.</p>
            <Button size="sm" variant="outline" onClick={() => setShowImages(true)}>Mostrar imágenes</Button>
          </div>
        )}
        {thread}
        {email.attachments.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Adjuntos">
            {email.attachments.map((att) => (
              <li key={att.id}>
                <a
                  href={`/api/emails/${email.id}/attachments/${att.id}`}
                  download={att.filename}
                  className="flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface-elevated px-3 py-2 text-xs text-text-primary transition-colors hover:bg-nav-hover lg:min-h-10"
                >
                  <HugeiconsIcon icon={FileAttachmentIcon} size={14} aria-hidden="true" className="text-text-secondary" />
                  <span className="max-w-[200px] truncate">{att.filename}</span>
                  <span className="text-text-secondary">{formatFileSize(att.size)}</span>
                  <HugeiconsIcon icon={Download01Icon} size={14} aria-hidden="true" className="text-text-secondary" />
                </a>
              </li>
            ))}
          </ul>
        )}

        {/* Blanco literal a propósito: el HTML del correo asume fondo blanco. */}
        <div className={`flex flex-1 flex-col overflow-clip rounded-surface border border-line ${email.bodyHtml ? "bg-[#ffffff]" : "bg-surface-elevated"}`}>
          {email.bodyHtml ? (
            <EmailFrame key={blockImages ? "blocked" : "full"} html={mailDocument(email.bodyHtml, blockImages)} title={`Contenido del correo: ${email.subject || "sin asunto"}`} />
          ) : email.bodyText ? (
            <div className="max-w-[75ch] whitespace-pre-wrap break-words p-4 text-sm leading-relaxed text-text-primary lg:p-6">{email.bodyText}</div>
          ) : (
            <EmptyState title="Este correo no tiene contenido" body={email.type === "DRAFT" ? "Pulsa «Editar» para escribirlo." : undefined} />
          )}
        </div>
      </div>
      {composer}
    </article>
  );
}
