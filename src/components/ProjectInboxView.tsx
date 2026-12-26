"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, Attachment01Icon } from "@hugeicons/core-free-icons";
import EmailFrame from "@/src/components/EmailFrame";
import SearchField from "@/src/components/vault/SearchField";
import { Button, DataList, EmptyState, ErrorState, LocalDate, Segmented, Skeleton } from "@/src/components/ui";
import { useNotifications } from "@/src/context/NotificationContext";
import { useToast } from "@/src/context/ToastContext";
import { useLoad } from "@/src/hooks/useLoad";
import { projectSection } from "@/src/lib/project-ui";
import { vaultRequest } from "@/src/lib/vault-ui";

type EmailListItem = {
  id: string;
  subject: string;
  fromAddress: string;
  fromName: string | null;
  toAddress: string;
  type: "RECEIVED" | "SENT" | "DRAFT";
  isRead: boolean;
  receivedAt: string;
  attachmentCount?: number;
};
type EmailDetail = EmailListItem & {
  bodyText: string | null;
  bodyHtml: string | null;
  ccAddress: string | null;
  attachments?: { id: string; filename: string }[];
  seenNotificationIds?: string[];
};
type EmailPage = { emails: EmailListItem[]; total: number };

const FOLDERS = [
  { value: "inbox", label: "Entrada" },
  { value: "sent", label: "Enviados" },
  { value: "archived", label: "Archivados" },
  { value: "spam", label: "Spam" },
];
const PAGE = 50;
const PANEL = "overflow-hidden rounded-surface border border-line bg-surface-elevated";

function EmailReading({ id, folder, onClose, onRead }: { id: string; folder: string; onClose: () => void; onRead: (detail: EmailDetail) => void }) {
  const { data: email, error, loading, retry } = useLoad<EmailDetail>("abrir el correo", `/api/emails/${id}`);
  const latest = useRef(onRead);
  useEffect(() => {
    latest.current = onRead;
  });
  useEffect(() => {
    if (email) latest.current(email);
  }, [email]);

  return (
    <section aria-label={email?.subject || "Correo"} className={PANEL}>
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-2 sm:px-3.5">
        <button type="button" autoFocus onClick={onClose} className="inline-flex min-h-11 lg:min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-text-secondary-strong hover:text-text-primary hover:underline">
          <HugeiconsIcon icon={ArrowLeft01Icon} size={16} aria-hidden="true" />
          Volver a la lista
        </button>
        {/* Responder, reenviar y archivar viven en Correo. */}
        <Link href={`/emails?box=${folder}&correo=${encodeURIComponent(id)}`} className="inline-flex min-h-11 lg:min-h-10 items-center px-2 text-sm font-semibold text-action-ink hover:underline">
          Abrir en Correo
        </Link>
      </div>
      {loading ? (
        <Skeleton shape="rows" count={4} label="Abriendo correo" />
      ) : !email ? (
        <ErrorState title={error} onRetry={retry} />
      ) : (
        <div className="flex flex-col gap-3 px-3.5 py-4 sm:px-5">
          <div className="text-sm text-text-secondary">
            <h2 className="break-words text-base font-semibold text-text-primary">{email.subject || "Sin asunto"}</h2>
            <p className="mt-1 break-words">
              {email.type === "SENT" ? `Para ${email.toAddress}` : `De ${email.fromName ? `${email.fromName} (${email.fromAddress})` : email.fromAddress}`} · <LocalDate iso={email.receivedAt} withTime />
            </p>
            {email.ccAddress && <p className="break-words">Copia a {email.ccAddress}</p>}
          </div>
          {email.attachments && email.attachments.length > 0 && (
            <ul aria-label="Adjuntos" className="flex flex-wrap gap-2">
              {email.attachments.map((file) => (
                <li key={file.id} className="min-w-0 max-w-full">
                  <a href={`/api/emails/${email.id}/attachments/${file.id}`} className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-control border border-line px-3 text-sm font-medium text-text-primary hover:bg-nav-hover lg:min-h-10">
                    <HugeiconsIcon icon={Attachment01Icon} size={16} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{file.filename}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {email.bodyHtml ? (
            <EmailFrame html={email.bodyHtml} sandbox="allow-same-origin" title="Cuerpo del correo" />
          ) : email.bodyText ? (
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text-primary">{email.bodyText}</p>
          ) : (
            <EmptyState title="Este correo no tiene texto" />
          )}
        </div>
      )}
    </section>
  );
}

function EmailList({ companyId, folder, query, onOpen, read }: { companyId: string; folder: string; query: string; onOpen: (id: string) => void; read: Set<string> }) {
  const { addToast } = useToast();
  const url = `/api/emails?companyId=${encodeURIComponent(companyId)}&folder=${folder}&limit=${PAGE}${query ? `&q=${encodeURIComponent(query)}` : ""}`;
  const { data, error, loading, retry, setData } = useLoad<EmailPage>("cargar los correos", url);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  async function more() {
    setLoadingMore(true);
    const result = await vaultRequest<EmailPage>("cargar más correos", `${url}&page=${page + 1}`);
    setLoadingMore(false);
    if (!result.ok) return addToast(result.error, "error");
    setPage(page + 1);
    // Si llegó correo nuevo entre medias, la página siguiente repite alguno: se quita.
    setData((current) => ({ total: result.data.total, emails: [...current.emails, ...result.data.emails.filter((email) => !current.emails.some((row) => row.id === email.id))] }));
  }

  if (loading) return <div className={PANEL}><Skeleton shape="rows" count={6} label="Cargando correos" /></div>;
  if (!data) return <div className={PANEL}><ErrorState title={error} onRetry={retry} /></div>;
  return (
    <>
      <div className={PANEL}>
        <DataList
          label="Correos"
          rows={data.emails}
          getKey={(email) => email.id}
          empty={<EmptyState title={query ? "Sin resultados" : "Sin correos en esta carpeta"} body={query ? `Ningún correo de esta carpeta coincide con «${query}».` : "Aquí salen los de la cuenta vinculada al proyecto."} />}
          renderRow={(email) => {
            const unread = !email.isRead && !read.has(email.id);
            return (
              <button type="button" id={`email-${email.id}`} onClick={() => onOpen(email.id)} className="group flex min-h-11 w-full min-w-0 items-center gap-3 text-left text-sm">
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-text-primary group-hover:underline ${unread ? "font-bold" : ""}`}>
                    {unread && <span className="sr-only">Sin leer. </span>}
                    {email.subject || "Sin asunto"}
                  </span>
                  <span className="block truncate text-xs text-text-secondary">{email.type === "SENT" ? `Para ${email.toAddress}` : email.fromName || email.fromAddress}</span>
                </span>
                {Boolean(email.attachmentCount) && <HugeiconsIcon icon={Attachment01Icon} size={16} className="shrink-0 text-text-secondary" aria-label="Con adjuntos" />}
                <span className="shrink-0 text-xs text-text-secondary"><LocalDate iso={email.receivedAt} /></span>
              </button>
            );
          }}
        />
      </div>
      {data.total > page * PAGE && (
        <Button variant="secondary" className="self-center" loading={loadingMore} onClick={() => void more()}>Ver más ({data.total - data.emails.length})</Button>
      )}
    </>
  );
}

/** Bandeja de la cuenta de correo vinculada: leer aquí, responder en Correo. */
export default function ProjectInboxView({ companyId }: { companyId: string }) {
  const { syncSeen } = useNotifications();
  const [folder, setFolder] = useState("inbox");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [read, setRead] = useState<Set<string>>(new Set());

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  function onRead(detail: EmailDetail) {
    syncSeen(detail.seenNotificationIds);
    setRead((current) => new Set(current).add(detail.id));
  }

  /** Vuelve a la lista con el foco en el correo que se abrió. */
  const closeEmail = () => {
    const opened = openId;
    flushSync(() => setOpenId(null));
    document.getElementById(`email-${opened}`)?.focus();
  };

  return (
    <div className={projectSection}>
      {openId && <EmailReading id={openId} folder={folder} onClose={closeEmail} onRead={onRead} />}
      {/* La lista sigue montada: al volver conserva lo cargado con «Ver más». */}
      <div hidden={Boolean(openId)} className={openId ? "" : "flex flex-col gap-4"}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Segmented label="Carpeta" value={folder} onChange={setFolder} options={FOLDERS} />
          <div className="sm:w-64"><SearchField value={search} onChange={setSearch} label="Buscar en esta carpeta" placeholder="Buscar correo" /></div>
        </div>
        <EmailList key={`${folder} ${query}`} companyId={companyId} folder={folder} query={query} onOpen={setOpenId} read={read} />
      </div>
    </div>
  );
}
