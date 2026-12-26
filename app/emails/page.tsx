"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  InboxIcon,
  SentIcon,
  Refresh01Icon,
  PencilEdit01Icon,
  Delete01Icon,
  Archive01Icon,
  MailReplyAllIcon,
  Forward01Icon,
  Cancel01Icon,
  Mail01Icon,
  ViewIcon,
  ViewOffIcon,
  Clock01Icon,
  SparklesIcon,
  MailsIcon,
  SpamIcon,
  FileAttachmentIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useEmailContext, formatLastEmailSync, type EmailFolder } from "@/src/context/EmailContext";
import { useEmailSync } from "@/src/context/EmailSyncContext";
import { useHeader } from "@/src/context/HeaderContext";
import { useNotifications } from "@/src/context/NotificationContext";
import { useAi } from "@/src/hooks/useAi";
import ModelSelector from "@/app/assistant/[id]/_components/ModelSelector";
import { useStoredAiModel } from "@/src/hooks/useStoredAiModel";
import { ActionMenu, Button, EmptyState, ErrorState, useDialog, type ActionMenuItem } from "@/src/components/ui";
import { useCreateIntent } from "@/src/hooks/useCreateIntent";
import { AccountDialog } from "@/src/components/email/AccountDialog";
import { EmailReader, EmailReaderError, EmailReaderSkeleton, mailDocument } from "@/src/components/email/EmailReader";
import { MailContextBar } from "@/src/components/email/MailContextBar";
import { EmailRow, EmailRowsSkeleton } from "@/src/components/email/EmailRow";
import { MailThread, type ThreadEmail } from "@/src/components/email/MailThread";
import { FOLDER_LABEL, folderOf, formatFileSize, formatWhen, isFolder, isPendingSend, sanitizeEmail, type EmailDetail, type EmailSummary, type MailCompany } from "@/src/components/email/types";
import { composeHtml, forwardSubject, htmlToPlain, localInputToIso, parseRecipients, quoteOf, replyAllCc, replySubject, splitComposed, toLocalInput } from "@/src/lib/email-compose";
import { createDraftSaver, type DraftRequests, type DraftSaver, type DraftSnapshot, type DraftStatus } from "@/src/lib/draft-saver";

const FOLDERS = Object.keys(FOLDER_LABEL) as EmailFolder[];
const PAGE_SIZE = 50;

type ComposeKind = "new" | "reply" | "followup" | "forward" | "draft";
const COMPOSE_TITLE: Record<ComposeKind, string> = { new: "Nuevo correo", reply: "Responder", followup: "Escribir seguimiento", forward: "Reenviar", draft: "Editar borrador" };
type ComposeFields = { to: string; cc: string; subject: string; bodyHtml: string; companyId: string; scheduledAt: string };
const EMPTY_COMPOSE: ComposeFields = { to: "", cc: "", subject: "", bodyHtml: "", companyId: "", scheduledAt: "" };

/** Responder o dar seguimiento: se escribe debajo del correo, con destinatario y asunto ya puestos. */
const isAnswer = (kind: ComposeKind) => kind === "reply" || kind === "followup";
/** Fila de un campo. Al escribir basta el cursor; el desplegable no tiene, y con el teclado se marca con un fondo suave. */
const FIELD_ROW = "-mx-5 flex items-center gap-3 px-5 py-3 has-[select:focus-visible]:bg-nav-hover";

const FOOT_BUTTON = "flex min-h-11 items-center justify-center gap-1.5 rounded-control border border-line bg-surface-elevated px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary max-sm:hidden lg:min-h-10";

/** Qué enseña cada carpeta vacía. */
const EMPTY_FOLDER: Record<EmailFolder, { title: string; body: string }> = {
  inbox: { title: "Entrada al día", body: "Los correos nuevos aparecerán aquí al actualizarse." },
  sent: { title: "Aún no has enviado correos", body: "Aquí verás los enviados y los programados." },
  drafts: { title: "Sin borradores", body: "Lo que dejes a medias se guarda solo y aparece aquí." },
  archived: { title: "Nada archivado", body: "Archiva lo que ya atendiste para sacarlo de Entrada sin borrarlo." },
  spam: { title: "Sin spam", body: "Lo que marques como spam llegará aquí." },
};

type ListState = { key: string; status: "ready" | "error"; emails: EmailSummary[]; total: number };
type DetailState = { id: string; status: "ready"; email: EmailDetail } | { id: string; status: "error" };

const snapshotOf = (fields: ComposeFields, quoteHtml: string, files: File[]): DraftSnapshot => ({
  to: fields.to,
  cc: fields.cc,
  subject: fields.subject,
  bodyHtml: composeHtml(fields.bodyHtml, quoteHtml),
  companyId: fields.companyId,
  files,
});

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** El correo que dice la dirección ahora mismo, no el de la última vez que se pintó la pantalla. */
const currentMail = () => new URLSearchParams(window.location.search).get("correo");
/** Atrás, y espera a que termine: quien navegue después no se cruza con esta vuelta. */
const goBack = () =>
  new Promise<void>((resolve) => {
    const done = () => {
      window.removeEventListener("popstate", done);
      clearTimeout(limit);
      resolve();
    };
    const limit = setTimeout(done, 500);
    window.addEventListener("popstate", done);
    window.history.back();
  });

const mailUrl = (folder: EmailFolder, emailId?: string) => `/emails?box=${folder}${emailId ? `&correo=${encodeURIComponent(emailId)}` : ""}`;

export default function EmailsPage() {
  return (
    <Suspense fallback={<div className="w-full lg:w-72 xl:w-88"><EmailRowsSkeleton /></div>}>
      <EmailsPageInner />
    </Suspense>
  );
}

function EmailsPageInner() {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const emailCtx = useEmailContext();
  const searchParams = useSearchParams();
  const { syncSeen } = useNotifications();
  const { selectedCompanyId, isSyncing, syncGeneration, lastSyncedAt, refreshUnread } = emailCtx;
  // La cifra es la de lo que se ve: con una cuenta elegida, solo la suya.
  const unreadCount = selectedCompanyId ? emailCtx.unreadByCompany[selectedCompanyId] ?? 0 : emailCtx.unreadCount;
  const { syncNow, syncFailed } = useEmailSync();
  const { setConfig, resetState } = useHeader();
  const { modelId: aiModelId, setModelId: setAiModelId } = useStoredAiModel();

  // La carpeta y el correo abierto viven en la dirección: Atrás funciona y un correo se puede enlazar.
  const boxParam = searchParams.get("box");
  const folder: EmailFolder = isFolder(boxParam) ? boxParam : "inbox";
  const openId = searchParams.get("correo");
  const companyParam = searchParams.get("company");

  const [companies, setCompanies] = useState<MailCompany[]>([]);
  const [companiesReady, setCompaniesReady] = useState(false);
  const [accountDialog, setAccountDialog] = useState<{ companyId: string | null } | null>(null);
  const accounts = companies.filter((c) => c.smtpHost || c.imapHost);

  useEffect(() => {
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    emailCtx.setFolder(folder);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder]);
  useEffect(() => {
    if (companyParam) emailCtx.setSelectedCompanyId(companyParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyParam]);

  const goToFolder = (next: EmailFolder) => window.history.pushState(null, "", mailUrl(next));

  // ── Lista ───────────────────────────────────────────────────────────────────
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [list, setList] = useState<ListState | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const limitRef = useRef(PAGE_SIZE);
  const listRequest = useRef(0);
  const listKey = `${folder}|${selectedCompanyId ?? ""}|${query}`;
  // Lo cargado solo vale para la carpeta, cuenta y búsqueda que se están viendo: nunca se muestran filas de otra.
  const current = list?.key === listKey ? list : null;
  const emails = current?.emails ?? [];
  const total = current?.total ?? 0;

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);
  const clearSearch = () => {
    setSearchText("");
    setQuery("");
  };
  const lastFolder = useRef(folder);
  useEffect(() => {
    if (lastFolder.current === folder) return;
    lastFolder.current = folder;
    clearSearch();
  }, [folder]);

  const loadEmails = useCallback(
    async (mode: "fresh" | "background" | "more") => {
      if (mode === "fresh") {
        limitRef.current = PAGE_SIZE;
        setList(null);
      }
      if (mode === "more") {
        limitRef.current += PAGE_SIZE;
        setLoadingMore(true);
      }
      const request = ++listRequest.current;
      try {
        const params = new URLSearchParams({ folder, limit: String(limitRef.current) });
        if (selectedCompanyId) params.set("companyId", selectedCompanyId);
        if (query) params.set("q", query);
        const res = await fetch(`/api/emails?${params}`);
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        // Una respuesta tardía de otra carpeta o búsqueda no pisa a la actual.
        if (request !== listRequest.current) return;
        setList({ key: listKey, status: "ready", emails: data.emails ?? [], total: data.total ?? 0 });
      } catch {
        if (request !== listRequest.current) return;
        if (mode === "more") {
          limitRef.current -= PAGE_SIZE;
          addToast("No se pudieron cargar más correos.", "error");
        } else {
          // Con filas de esta misma carpeta a la vista, un fallo del refresco automático no las quita.
          setList((prev) => (prev?.key === listKey && prev.status === "ready" ? prev : { key: listKey, status: "error", emails: [], total: 0 }));
        }
      } finally {
        if (mode === "more") setLoadingMore(false);
      }
    },
    [folder, selectedCompanyId, query, listKey, addToast],
  );

  useEffect(() => {
    void loadEmails("fresh");
    // Relee la base solo con la pestaña visible (el IMAP lo dispara EmailSyncContext / cron-job.org).
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void loadEmails("background");
      refreshUnread();
    }, 60_000);
    return () => clearInterval(timer);
  }, [loadEmails, refreshUnread]);

  const lastGeneration = useRef(syncGeneration);
  useEffect(() => {
    if (lastGeneration.current === syncGeneration) return;
    lastGeneration.current = syncGeneration;
    void loadEmails("background");
  }, [syncGeneration, loadEmails]);

  const updateRow = (id: string, patch: Partial<EmailSummary>) =>
    setList((prev) => prev && { ...prev, emails: prev.emails.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const removeRow = (id: string) =>
    setList((prev) => prev && prev.emails.some((e) => e.id === id) ? { ...prev, emails: prev.emails.filter((e) => e.id !== id), total: prev.total - 1 } : prev);

  // ── Correo abierto ──────────────────────────────────────────────────────────
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [detailAttempt, setDetailAttempt] = useState(0);
  const openDetail = detail && detail.id === openId ? detail : null;
  const openedFromList = useRef(false);
  const readerRef = useRef<HTMLDivElement>(null);
  /** Guarda y cierra el redactor si hay uno abierto. Falso: la persona prefirió seguir escribiendo. */
  const finishRef = useRef<() => Promise<boolean>>(async () => true);

  const openEmail = async (id: string) => {
    if (id === openId || !(await finishRef.current())) return;
    // Del primero se vuelve a la lista con Atrás; saltar de uno a otro no llena el historial.
    if (currentMail()) window.history.replaceState(null, "", mailUrl(folder, id));
    else {
      openedFromList.current = true;
      window.history.pushState(null, "", mailUrl(folder, id));
    }
  };
  const closeEmail = async () => {
    if (openId && (await finishRef.current())) await hideEmail();
  };
  const hideEmail = async () => {
    if (!currentMail()) return;
    if (openedFromList.current) await goBack();
    else window.history.replaceState(null, "", mailUrl(folder));
  };
  /** Tras archivar o borrar el abierto se pasa al siguiente. En móvil se vuelve a la lista. */
  const openNext = async (id: string) => {
    if (currentMail() !== id) return;
    const index = emails.findIndex((e) => e.id === id);
    const next = index === -1 || folder === "drafts" ? undefined : emails[index + 1] ?? emails[index - 1];
    if (next && window.matchMedia("(min-width: 1024px)").matches) await openEmail(next.id);
    else await closeEmail();
  };
  /** Otro correo de la conversación puede estar en otra carpeta; Atrás vuelve a este. */
  const openFromThread = async (email: ThreadEmail) => {
    if (!(await finishRef.current())) return;
    openedFromList.current = false;
    window.history.pushState(null, "", mailUrl(folderOf(email), email.id));
  };

  useEffect(() => {
    if (!openId) return;
    let alive = true;
    fetch(`/api/emails/${encodeURIComponent(openId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((data) => {
        // Abrirlo ya lo marcó como leído en el servidor, aunque la persona haya pasado a otro.
        syncSeen(data.seenNotificationIds);
        updateRow(openId, { isRead: true });
        refreshUnread();
        if (alive) setDetail({ id: openId, status: "ready", email: data });
      })
      .catch(() => {
        if (alive) setDetail({ id: openId, status: "error" });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, detailAttempt]);

  // En móvil la lista y el correo se turnan: el foco pasa al que se ve y vuelve a la fila de la que salió.
  const lastOpenId = useRef<string | null>(null);
  useEffect(() => {
    const previous = lastOpenId.current;
    lastOpenId.current = openId;
    if (openId === previous) return;
    if (openId) {
      if (document.activeElement === document.body || document.activeElement?.getClientRects().length === 0) readerRef.current?.focus();
      return;
    }
    openedFromList.current = false;
    // Un borrador se vuelve a leer siempre: abrir la copia de antes pisaría lo guardado después.
    setDetail((prev) => (prev?.status === "ready" && prev.email.type === "DRAFT" ? null : prev));
    if (previous) document.querySelector<HTMLElement>(`[data-email-row="${CSS.escape(previous)}"]`)?.focus();
  }, [openId]);

  // Cambiar de cuenta cierra el correo abierto, que puede ser de otra.
  const lastCompany = useRef(selectedCompanyId);
  useEffect(() => {
    if (lastCompany.current === selectedCompanyId) return;
    const arrivedByLink = lastCompany.current === null && companyParam === selectedCompanyId;
    lastCompany.current = selectedCompanyId;
    if (openId && !arrivedByLink) window.history.replaceState(null, "", mailUrl(folder));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${folder === "inbox" && unreadCount > 0 ? `(${unreadCount}) ` : ""}${FOLDER_LABEL[folder]} · Correo`;
    return () => {
      document.title = previous;
    };
  }, [folder, unreadCount]);

  // ── Acciones sobre un correo ────────────────────────────────────────────────
  const patchEmail = async (id: string, patch: object, failure: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/emails/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(res.status));
      syncSeen(data.seenNotificationIds);
      refreshUnread();
      return true;
    } catch {
      addToast(failure, "error");
      return false;
    }
  };

  // `loadEmails` cambia con la carpeta; «Deshacer» se pulsa después y tiene que usar la de ese momento.
  const loadRef = useRef(loadEmails);
  useEffect(() => {
    loadRef.current = loadEmails;
  }, [loadEmails]);

  /** Lo saca de la carpeta que se ve, con «Deshacer». */
  const moveEmail = async (id: string, patch: object, undo: object | null, done: string, failure: string) => {
    if (!(await patchEmail(id, patch, failure))) return;
    removeRow(id);
    void openNext(id);
    addToast(done, "success", undo ? {
      label: "Deshacer",
      onClick: () => void patchEmail(id, undo, "No se pudo deshacer.").then((ok) => { if (ok) void loadRef.current("background"); }),
    } : undefined);
  };

  type Actionable = Pick<EmailSummary, "id" | "type" | "isRead" | "isArchived" | "isSpam">;
  const archive = (e: Actionable) => moveEmail(e.id, { isArchived: true }, { isArchived: false }, "Correo archivado.", "No se pudo archivar. Vuelve a intentarlo.");
  const restore = (e: Actionable) =>
    e.isSpam
      ? moveEmail(e.id, { isSpam: false }, { isSpam: true }, "Correo movido a Entrada.", "No se pudo mover. Vuelve a intentarlo.")
      : moveEmail(e.id, { isArchived: false }, { isArchived: true }, e.type === "SENT" ? "Correo devuelto a Enviados." : "Correo movido a Entrada.", "No se pudo mover. Vuelve a intentarlo.");
  const markSpam = (e: Actionable) => moveEmail(e.id, { isSpam: true }, { isSpam: false, isArchived: e.isArchived }, "Correo marcado como spam.", "No se pudo marcar como spam. Vuelve a intentarlo.");
  const toggleRead = async (e: Actionable) => {
    if (!(await patchEmail(e.id, { isRead: !e.isRead }, "No se pudo cambiar. Vuelve a intentarlo."))) return;
    updateRow(e.id, { isRead: !e.isRead });
    setDetail((prev) => (prev?.id === e.id && prev.status === "ready" ? { ...prev, email: { ...prev.email, isRead: !e.isRead } } : prev));
  };
  const remove = async (e: Actionable) => {
    const draft = e.type === "DRAFT";
    const ok = await confirm({
      title: draft ? "Eliminar borrador" : "Eliminar correo",
      description: draft ? "Se borrará lo escrito. Esto no se puede deshacer." : "Se borrará del CRM y no volverá al sincronizar. Esto no se puede deshacer.",
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/emails/${e.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      syncSeen((await res.json().catch(() => ({}))).seenNotificationIds);
      refreshUnread();
      removeRow(e.id);
      void openNext(e.id);
      addToast(draft ? "Borrador eliminado." : "Correo eliminado.", "success");
    } catch {
      addToast("No se pudo eliminar. Vuelve a intentarlo.", "error");
    }
  };
  const cancelSchedule = async (id: string) => {
    try {
      const res = await fetch(`/api/emails/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancelSchedule: true }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        addToast(res.status === 409 ? data.error : "No se pudo cancelar el envío. Vuelve a intentarlo.", "error");
        return;
      }
      addToast("Envío cancelado. El correo está en Borradores.", "success");
      setDetail(null);
      setDetailAttempt((n) => n + 1);
      window.history.replaceState(null, "", mailUrl("drafts", id));
    } catch {
      addToast("Sin conexión. El envío sigue programado.", "error");
    }
  };

  const secondaryActions = (e: Actionable): ActionMenuItem[] => [
    ...(e.type === "RECEIVED" ? [{ key: "read", label: e.isRead ? "Marcar como no leído" : "Marcar como leído", icon: e.isRead ? ViewOffIcon : ViewIcon, onSelect: () => void toggleRead(e) }] : []),
    ...(e.type === "RECEIVED" && !e.isSpam ? [{ key: "spam", label: "Marcar como spam", icon: SpamIcon, onSelect: () => void markSpam(e) }] : []),
  ];
  const moveActions = (e: Actionable): ActionMenuItem[] => [
    ...(e.isSpam || e.isArchived
      ? [{ key: "restore", label: e.isSpam ? "No es spam" : e.type === "SENT" ? "Devolver a Enviados" : "Mover a Entrada", icon: InboxIcon, onSelect: () => void restore(e) }]
      : e.type !== "DRAFT" ? [{ key: "archive", label: "Archivar", icon: Archive01Icon, onSelect: () => void archive(e) }] : []),
  ];
  const deleteAction = (e: Actionable): ActionMenuItem => ({ key: "delete", label: e.type === "DRAFT" ? "Eliminar borrador" : "Eliminar correo", icon: Delete01Icon, tone: "danger", onSelect: () => void remove(e) });
  const replyActions = (e: EmailDetail): ActionMenuItem[] => [
    ...(e.type === "RECEIVED" && !e.isSpam && ccForAll(e) ? [{ key: "reply-all", label: "Responder a todos", icon: MailReplyAllIcon, onSelect: () => void openReply(e, true) }] : []),
    ...(e.type !== "DRAFT" ? [{ key: "forward", label: "Reenviar", icon: Forward01Icon, onSelect: () => void openForward(e) }] : []),
  ];

  // ── Cuentas y sincronización ────────────────────────────────────────────────
  const fetchCompanies = useCallback(async () => {
    try {
      const res = await fetch("/api/companies");
      if (!res.ok) return;
      setCompanies(await res.json());
      setCompaniesReady(true);
    } catch {
      // La barra lateral ya avisa y ofrece reintentar.
    }
  }, []);
  useEffect(() => {
    void fetchCompanies();
  }, [fetchCompanies]);
  useEffect(() => {
    emailCtx.setCompanies(companies);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companies]);

  const handleSync = async (reset = false, companyId: string | null = selectedCompanyId) => {
    const target = companyId ? companies.find((c) => c.id === companyId) : null;
    if (companiesReady && !(target ? target.imapHost : companies.some((c) => c.imapHost))) {
      addToast("Falta configurar la recepción de correos.", "error");
      setAccountDialog({ companyId: target?.id ?? accounts[0]?.id ?? null });
      return;
    }
    const result = await syncNow({ reset, companyId });
    if (result.status === "done") {
      if (result.errorDetails?.length) addToast("Alguna cuenta no se pudo actualizar. Revisa su configuración.", "error");
      else if (result.newEmailsFetched > 0) addToast(result.newEmailsFetched === 1 ? "1 correo nuevo." : `${result.newEmailsFetched} correos nuevos.`, "success");
      else addToast("Todo al día. No hay correos nuevos.", "success");
    } else if (result.status === "skipped") {
      if (result.reason === "no-imap") addToast("Falta configurar la recepción de correos.", "error");
      else if (result.reason === "busy") addToast("Ya se están actualizando los correos.", "info");
      else addToast("Se actualizó hace un momento. Espera 2 minutos para repetirlo.", "info");
    } else {
      addToast("No se pudieron actualizar los correos. Vuelve a intentarlo.", "error");
    }
  };

  useEffect(() => {
    emailCtx.setOnCompose(() => openNewComposeRef.current());
    emailCtx.setOnSync((reset?: boolean) => void handleSync(reset ?? false));
    emailCtx.setOnOpenConfig((company) => setAccountDialog({ companyId: company?.id ?? null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, companies]);

  useEffect(() => {
    setConfig({
      title: FOLDER_LABEL[folder],
      hideBarOnMobile: Boolean(openId),
      actions: [
        // Sin barra lateral (móvil y tableta): redactar, carpeta y cuenta desde la cabecera.
        { key: "compose", icon: PencilEdit01Icon, label: "Redactar", active: true, compactOnly: true, floating: true, onClick: () => openNewComposeRef.current() },
        {
          key: "folder",
          icon: InboxIcon,
          label: `Carpeta y cuenta: ${FOLDER_LABEL[folder]}`,
          compactOnly: true,
          menu: [
            ...FOLDERS.map((f) => ({ label: f === "inbox" && unreadCount > 0 ? `${FOLDER_LABEL[f]} (${unreadCount})` : FOLDER_LABEL[f], checked: f === folder, onClick: () => goToFolder(f) })),
            ...(accounts.length > 1 ? [{ heading: "Cuenta", label: "Todas", checked: selectedCompanyId === null, onClick: () => emailCtx.setSelectedCompanyId(null) }] : []),
            ...(accounts.length > 1 ? accounts.map((c) => ({ label: c.name, checked: selectedCompanyId === c.id, onClick: () => emailCtx.setSelectedCompanyId(c.id) })) : []),
            ...accounts.map((c, i) => ({ heading: i === 0 ? "Configurar" : undefined, label: `Cuenta de ${c.name}`, onClick: () => setAccountDialog({ companyId: c.id }) })),
            { heading: accounts.length === 0 ? "Configurar" : undefined, label: "Conectar cuenta", onClick: () => setAccountDialog({ companyId: null }) },
          ],
        },
        { key: "sync", icon: Refresh01Icon, label: "Actualizar correos", disabled: isSyncing, spinning: isSyncing, onClick: () => void handleSync() },
        { key: "campaigns", icon: MailsIcon, label: "Campañas de correo", href: "/campaigns", compactOnly: true },
      ],
    });
    return () => setConfig({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, isSyncing, Boolean(openId), selectedCompanyId, companies, unreadCount]);

  const { setPageContext } = useAi();
  useEffect(() => {
    setPageContext({ page: "email", label: "Vista de emails" });
    return () => setPageContext(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Redactar ────────────────────────────────────────────────────────────────
  const [isComposing, setIsComposing] = useState(false);
  const [composeKind, setComposeKind] = useState<ComposeKind>("new");
  // `bodyHtml` guarda lo que la persona escribe: texto normal, o HTML si lo pega a propósito.
  const [composeData, setComposeData] = useState<ComposeFields>(EMPTY_COMPOSE);
  const [quoteHtml, setQuoteHtml] = useState("");
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [showCc, setShowCc] = useState(false);
  const [composeError, setComposeError] = useState("");
  const [composeErrorField, setComposeErrorField] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  /** Sube con cada envío: la conversación abierta se vuelve a leer. */
  const [threadVersion, setThreadVersion] = useState(0);
  // Se guarda solo como borrador mientras se escribe.
  const saverRef = useRef<DraftSaver | null>(null);
  const [draftStatus, setDraftStatus] = useState<DraftStatus>("idle");
  /** Responder ocurre dentro del correo abierto; lo demás, en una ventana. */
  const [composeInline, setComposeInline] = useState(false);
  const [closing, setClosing] = useState(false);
  // Al responder, destinatario y asunto ya están puestos: se enseñan en una línea.
  const [showFields, setShowFields] = useState(true);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [previewCompose, setPreviewCompose] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  type ContactOption = { id: string; firstName: string; lastName: string | null; email: string | null };
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [showContactDropdown, setShowContactDropdown] = useState(false);
  const [contactIndex, setContactIndex] = useState(-1);
  const contactInputRef = useRef<HTMLInputElement>(null);
  const contactDropdownRef = useRef<HTMLDivElement>(null);
  const [showAiDraft, setShowAiDraft] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiTone, setAiTone] = useState<"formal" | "casual" | "friendly">("formal");
  const [aiResult, setAiResult] = useState<{ subject: string; body: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  /** Cambia un campo; el error del intento anterior deja de valer. */
  const editField = (patch: Partial<ComposeFields>) => {
    setComposeData((p) => ({ ...p, ...patch }));
    if (!composeErrorField) return;
    setComposeError("");
    setComposeErrorField(null);
  };
  const fieldError = (field: string) => (composeErrorField === field ? { "aria-invalid": true, "aria-describedby": "compose-error" } : {});

  // Se sugiere para la última dirección que se está escribiendo; las anteriores no se tocan.
  const contactQuery = (composeData.to.split(/[,;]/).pop() ?? "").trim().toLowerCase();
  const contactMatches = showContactDropdown && contactQuery
    ? contacts.filter((c) => c.email!.toLowerCase() !== contactQuery && `${c.firstName} ${c.lastName ?? ""} ${c.email}`.toLowerCase().includes(contactQuery)).slice(0, 8)
    : [];
  const pickContact = (address: string) => {
    editField({ to: [...composeData.to.split(/[,;]/).slice(0, -1).map((s) => s.trim()).filter(Boolean), address].join(", ") });
    setShowContactDropdown(false);
    setContactIndex(-1);
  };
  const loadContacts = () => {
    if (contacts.length > 0) return;
    fetch("/api/contacts")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: ContactOption[]) => setContacts(data.filter((c) => c.email)))
      .catch(() => {});
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1] || "");
      reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
      reader.readAsDataURL(file);
    });
  const attachmentPayload = (files: readonly File[]) =>
    Promise.all(files.map(async (f) => ({ filename: f.name, contentType: f.type || "application/octet-stream", data: await fileToBase64(f) })));

  const sendDraft = (url: string, method: "POST" | "PATCH", body: object) =>
    fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const draftRequests: DraftRequests = {
    create: async ({ files, ...fields }) => {
      const res = await sendDraft("/api/emails/drafts", "POST", { ...fields, autosave: true, attachments: await attachmentPayload(files) });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()).email.id as string;
    },
    update: async (id, { files, ...fields }, withFiles) => {
      const res = await sendDraft(`/api/emails/${id}`, "PATCH", { ...fields, ...(withFiles ? { attachments: await attachmentPayload(files) } : {}) });
      if (res.status === 404) return false;
      if (!res.ok) throw new Error(String(res.status));
      return true;
    },
    remove: async (id) => {
      const res = await fetch(`/api/emails/${id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
    },
  };

  const composeSession = useRef(0);
  const composeOpener = useRef<HTMLElement | null>(null);
  // El redactor tiene su propia entrada en el historial: Atrás lo cierra a él y no al correo de debajo.
  const composeEntry = useRef(false);
  const startCompose = async (kind: ComposeKind, fields: Partial<ComposeFields>, extra: { quote?: string; replyTo?: string; draft?: string; filesFrom?: EmailDetail } = {}) => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Con otro a medias, primero se guarda ese.
    if (saverRef.current && !(await finishRef.current())) return;
    const senders = companies.filter((c) => c.smtpHost);
    const preferred = fields.companyId || selectedCompanyId || "";
    const companyId = senders.some((c) => c.id === preferred) ? preferred : senders.length === 1 ? senders[0].id : "";
    const data = { ...EMPTY_COMPOSE, ...fields, companyId };
    const session = ++composeSession.current;
    composeOpener.current = opener;
    saverRef.current = createDraftSaver(snapshotOf(data, extra.quote ?? "", []), extra.draft ?? null, draftRequests, setDraftStatus);
    setDraftStatus("idle");
    setComposeKind(kind);
    setComposeInline(isAnswer(kind));
    setShowFields(!isAnswer(kind) || !companyId);
    setClosing(false);
    setComposeData(data);
    setQuoteHtml(extra.quote ?? "");
    setReplyToId(extra.replyTo ?? null);
    setShowCc(Boolean(data.cc));
    setComposeError("");
    setComposeErrorField(null);
    setAttachments([]);
    setLoadingFiles(false);
    setPreviewCompose(false);
    setShowSchedulePicker(false);
    setShowContactDropdown(false);
    setShowAiDraft(false);
    setAiResult(null);
    setAiPrompt("");
    setIsComposing(true);
    window.history.pushState(null, "", window.location.href);
    composeEntry.current = true;
    loadContacts();

    const source = extra.filesFrom;
    if (!source?.attachments.length) return;
    // Los archivos del original viajan con el reenvío o el borrador.
    setLoadingFiles(true);
    saverRef.current.setLoadingFiles(true);
    Promise.all(
      source.attachments.map(async (att) => {
        const res = await fetch(`/api/emails/${source.id}/attachments/${att.id}`);
        if (!res.ok) throw new Error(att.filename);
        return new File([await res.blob()], att.filename, { type: att.contentType });
      }),
    )
      .then((files) => {
        if (session !== composeSession.current) return;
        saverRef.current?.filesLoaded(files);
        setAttachments((prev) => [...files, ...prev]);
        setLoadingFiles(false);
      })
      .catch(() => {
        if (session !== composeSession.current) return;
        // Seguir sin ellos los perdería al guardar: mejor no abrir a medias.
        void leaveCompose();
        addToast("No se pudieron cargar los adjuntos. Vuelve a intentarlo.", "error");
      });
  };

  const openNewComposeRef = useRef<(to?: string) => void>(() => {});
  useEffect(() => {
    openNewComposeRef.current = (to) => void startCompose("new", to ? { to } : {});
  });
  useCreateIntent("correo", (prefill) => openNewComposeRef.current(prefill?.to), companiesReady);

  // /emails?compose=true&to=…&subject=…&body=… (lo usa el asistente). Espera a las cuentas para elegir la de envío.
  const composeLinkDone = useRef(false);
  useEffect(() => {
    if (composeLinkDone.current || !companiesReady || searchParams.get("compose") !== "true") return;
    composeLinkDone.current = true;
    window.history.replaceState(null, "", mailUrl(folder));
    void startCompose("new", { to: searchParams.get("to") ?? "", subject: searchParams.get("subject") ?? "", bodyHtml: searchParams.get("body") ?? "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companiesReady, searchParams]);

  const openDraft = (email: EmailDetail) => {
    const { body, quoteHtml: quote } = splitComposed(email.bodyHtml || email.bodyText || "");
    return startCompose(
      "draft",
      { to: email.toAddress, cc: email.ccAddress ?? "", subject: email.subject === "(sin asunto)" ? "" : email.subject, bodyHtml: body, companyId: email.companyId },
      { quote, draft: email.id, filesFrom: email },
    );
  };
  const ccForAll = (email: EmailDetail) => {
    const own = companies.find((c) => c.id === email.companyId);
    return replyAllCc(email, [own?.smtpFromEmail, own?.smtpUser, own?.imapUser]);
  };
  const openReply = (email: EmailDetail, all = false) =>
    startCompose(
      "reply",
      { to: sanitizeEmail(email.fromAddress, ""), cc: all ? ccForAll(email) : "", subject: replySubject(email.subject), companyId: email.companyId },
      { quote: quoteOf(email), replyTo: email.id },
    );
  const openFollowUp = (email: EmailDetail) =>
    startCompose(
      "followup",
      { to: email.toAddress, cc: email.ccAddress ?? "", subject: replySubject(email.subject), companyId: email.companyId },
      { quote: quoteOf(email), replyTo: email.id },
    );
  const openForward = (email: EmailDetail) =>
    startCompose("forward", { subject: forwardSubject(email.subject), companyId: email.companyId }, { quote: quoteOf(email), filesFrom: email });

  // Un borrador se abre para seguir escribiéndolo, sin pasar antes por su lectura.
  const draftOpened = useRef<string | null>(null);
  useEffect(() => {
    if (!openId) draftOpened.current = null;
    if (!openId || openDetail?.status !== "ready" || openDetail.email.type !== "DRAFT") return;
    if (!companiesReady || isComposing || draftOpened.current === openId) return;
    draftOpened.current = openId;
    void openDraft(openDetail.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, openDetail, companiesReady, isComposing]);

  // ── Guardar y cerrar el redactor ────────────────────────────────────────────
  useEffect(() => {
    const saver = saverRef.current;
    if (!isComposing || !saver) return;
    saver.update(snapshotOf(composeData, quoteHtml, attachments));
    if (isSending || !saver.needsSave()) return;
    const timer = setTimeout(() => void saver.save(), 1500);
    return () => clearTimeout(timer);
  }, [isComposing, isSending, loadingFiles, composeData, quoteHtml, attachments]);
  // Al irse a otra pantalla del CRM se guarda lo último; al cerrar la pestaña, el navegador avisa si falta algo.
  useEffect(() => () => {
    const saver = saverRef.current;
    if (saver?.needsSave()) void saver.save();
  }, []);
  useEffect(() => {
    if (!isComposing) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (isSending || saverRef.current?.needsSave()) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isComposing, isSending]);

  /** Quita el redactor de la pantalla y su entrada del historial. No guarda ni borra. */
  const leaveCompose = async () => {
    composeSession.current++;
    saverRef.current = null;
    setIsComposing(false);
    setClosing(false);
    const opener = composeOpener.current;
    setTimeout(() => {
      if (document.activeElement === document.body && opener?.isConnected) opener.focus();
    });
    if (!composeEntry.current) return;
    composeEntry.current = false;
    await goBack();
  };
  /** El borrador cambió: se relee donde se esté viendo. */
  const refreshDraft = (id: string | null) => {
    if (id && openId === id) setDetailAttempt((n) => n + 1);
    if (folder === "drafts") void loadRef.current("background");
  };

  const composeDialogRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef<Promise<boolean> | null>(null);
  const saveAndClose = async (): Promise<boolean> => {
    const saver = saverRef.current;
    if (!saver) return true;
    if (isSending) return false;
    setClosing(true);
    const result = await saver.finish();
    if (result === "failed") {
      setClosing(false);
      const discard = await confirm({
        title: "No se pudo guardar",
        description: loadingFiles
          ? "Los adjuntos aún se están cargando. Espera un momento o descarta el correo."
          : composeData.companyId
            ? "Revisa tu conexión y vuelve a intentarlo. Si lo descartas, se pierde lo que falta por guardar."
            : "Elige la cuenta de envío para guardarlo en Borradores. Si lo descartas, se pierde lo escrito.",
        confirmText: "Descartar",
        cancelText: "Seguir escribiendo",
        variant: "warning",
      });
      if (!discard) return false;
    }
    const id = saver.draftId;
    await leaveCompose();
    refreshDraft(id);
    if (composeKind === "draft") await hideEmail();
    if (result === "saved" && id) {
      addToast(composeData.scheduledAt ? "Guardado en Borradores, sin la hora programada." : "Guardado en Borradores.", "success", {
        label: "Abrir",
        onClick: () => window.history.pushState(null, "", mailUrl("drafts", id)),
      });
    }
    return true;
  };
  const finishCompose = () =>
    (closingRef.current ??= saveAndClose().finally(() => {
      closingRef.current = null;
    }));
  useEffect(() => {
    finishRef.current = finishCompose;
  });
  const discardCompose = async () => {
    const saver = saverRef.current;
    if (!saver || isSending) return;
    const editing = composeKind === "draft";
    if (saver.hasChanges()) {
      const ok = await confirm({
        title: editing ? "¿Descartar los cambios?" : "¿Descartar este correo?",
        description: editing ? "El borrador volverá a como estaba al abrirlo." : "Se borrará lo escrito, también de Borradores. Esto no se puede deshacer.",
        confirmText: "Descartar",
        cancelText: "Seguir escribiendo",
        variant: "warning",
      });
      if (!ok) return;
    }
    const discarded = await saver.discard();
    await leaveCompose();
    refreshDraft(saver.draftId);
    if (editing) await hideEmail();
    if (!discarded) addToast("No se pudo descartar. Sigue en Borradores.", "error");
  };

  useEffect(() => {
    const onBack = () => {
      if (!composeEntry.current) return;
      composeEntry.current = false;
      void finishRef.current().then((closed) => {
        if (closed) return;
        window.history.pushState(null, "", window.location.href);
        composeEntry.current = true;
      });
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  // Se cambió de carpeta o de correo con una respuesta a medias: se guarda y se cierra.
  useEffect(() => {
    if (!isComposing || !composeInline || openId === replyToId) return;
    composeEntry.current = false;
    void finishRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  // Si el correo que se responde ya no está a la vista, lo escrito sigue en una ventana.
  const inline = isComposing && composeInline && openId === replyToId && openDetail?.status === "ready";
  useDialog(composeDialogRef, isComposing && !inline && !(closing && composeInline), () => void finishCompose());
  // Se empieza por lo que falta: el mensaje al responder, el destinatario en lo demás.
  useEffect(() => {
    if (!isComposing) return;
    if (isAnswer(composeKind) || composeKind === "draft") bodyRef.current?.focus();
    else contactInputRef.current?.focus();
  }, [isComposing, composeKind]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    const oversized = files.find((f) => f.size > 10 * 1024 * 1024);
    if (oversized) return addToast(`«${oversized.name}» supera 10 MB.`, "error");
    const combined = [...attachments, ...files];
    if (combined.length > 10) return addToast("Puedes adjuntar hasta 10 archivos.", "error");
    if (combined.reduce((sum, f) => sum + f.size, 0) > 20 * 1024 * 1024) return addToast("Los adjuntos superan 20 MB en total.", "error");
    setAttachments(combined);
  };

  const openSchedule = () => {
    setShowSchedulePicker(true);
    setTimeout(() => document.getElementById("compose-schedule")?.focus());
  };
  const clearSchedule = () => {
    setShowSchedulePicker(false);
    editField({ scheduledAt: "" });
    setTimeout(() => {
      const open = document.getElementById("compose-schedule-open");
      (open?.getClientRects().length ? open : bodyRef.current)?.focus();
    });
  };

  /** Qué falta para enviar, con el campo al que ir. */
  const composeProblem = (): { message: string; field: string } | null => {
    if (!composeData.companyId) return { message: "Elige la cuenta desde la que se envía.", field: "compose-account" };
    const to = parseRecipients(composeData.to);
    if (to.count === 0) return { message: "Escribe a quién va dirigido.", field: "compose-to" };
    if (to.invalid.length > 0) return { message: `Revisa la dirección «${to.invalid[0]}» en «Para».`, field: "compose-to" };
    const cc = parseRecipients(composeData.cc);
    if (cc.invalid.length > 0) return { message: `Revisa la dirección «${cc.invalid[0]}» en «CC».`, field: "compose-cc" };
    if (!composeData.subject.trim()) return { message: "Escribe el asunto.", field: "compose-subject" };
    if (!composeData.bodyHtml.trim() && composeKind !== "forward") return { message: "Escribe el mensaje.", field: "compose-body" };
    if (showSchedulePicker && !composeData.scheduledAt) return { message: "Elige la fecha y la hora, o quita la programación.", field: "compose-schedule" };
    if (composeData.scheduledAt && new Date(composeData.scheduledAt).getTime() <= Date.now()) return { message: "La hora programada ya pasó. Elige otra.", field: "compose-schedule" };
    return null;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    const problem = composeProblem();
    if (problem) {
      setComposeError(problem.message);
      setComposeErrorField(problem.field);
      if (problem.field === "compose-body") setPreviewCompose(false);
      else if (problem.field !== "compose-schedule") setShowFields(true);
      setTimeout(() => document.getElementById(problem.field)?.focus());
      return;
    }
    const saver = saverRef.current;
    if (!saver) return;
    setComposeError("");
    setComposeErrorField(null);
    setIsSending(true);
    let sent = false;
    try {
      const draftId = await saver.pause();
      const files = await attachmentPayload(attachments);
      const res = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: composeData.companyId,
          to: parseRecipients(composeData.to).value,
          cc: parseRecipients(composeData.cc).value || undefined,
          subject: composeData.subject.trim(),
          bodyHtml: composeHtml(composeData.bodyHtml, quoteHtml),
          scheduledAt: localInputToIso(composeData.scheduledAt),
          draftId: draftId || undefined,
          replyToId: replyToId || undefined,
          attachments: files.length > 0 ? files : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // El fallo se queda junto al botón: un aviso que se va solo dejaría sin saber qué corregir.
        setComposeError(data.error || "No se pudo enviar el correo. Vuelve a intentarlo.");
        return;
      }
      addToast(data.scheduled ? `Correo programado para el ${formatWhen(composeData.scheduledAt)}.` : "Correo enviado.", "success");
      sent = true;
      setThreadVersion((n) => n + 1);
      await leaveCompose();
      if (draftId && openId === draftId) await closeEmail();
      if (folder === "sent" || folder === "drafts") void loadEmails("background");
    } catch {
      setComposeError("Sin conexión. El correo no se envió.");
    } finally {
      if (!sent) saver.resume();
      setIsSending(false);
    }
  };

  // Al responder, la IA lee el correo original: la instrucción es opcional.
  const aiReplyTo = isAnswer(composeKind) ? replyToId : null;
  const canDraftWithAi = Boolean(aiPrompt.trim() || aiReplyTo);
  const handleAiDraft = async () => {
    if (!canDraftWithAi || aiLoading) return;
    setAiLoading(true);
    setAiResult(null);
    try {
      const res = await fetch("/api/ai/draft-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt, recipientEmail: composeData.to || undefined, tone: aiTone, modelId: aiModelId, replyToId: aiReplyTo || undefined }),
      });
      const data = (await res.json()) as { subject?: string; body?: string; error?: string };
      if (!res.ok || !data.subject) {
        addToast(data.error ?? "No se pudo generar el borrador.", "error");
        return;
      }
      setAiResult({ subject: data.subject, body: data.body ?? "" });
    } catch {
      addToast("Sin conexión. No se generó el borrador.", "error");
    } finally {
      setAiLoading(false);
    }
  };
  // Se añade antes de lo escrito, nunca encima; el asunto solo si falta.
  const insertAiResult = () => {
    if (!aiResult) return;
    const { subject, bodyHtml } = composeData;
    const text = htmlToPlain(aiResult.body);
    setComposeData((p) => ({ ...p, subject: p.subject.trim() ? p.subject : aiResult.subject, bodyHtml: p.bodyHtml.trim() ? `${text}\n\n${p.bodyHtml}` : text }));
    setShowAiDraft(false);
    setAiResult(null);
    setAiPrompt("");
    addToast("Texto de la IA añadido.", "success", { label: "Deshacer", onClick: () => setComposeData((p) => ({ ...p, subject, bodyHtml })) });
  };

  // ── Atajos ──────────────────────────────────────────────────────────────────
  const onShortcut = (event: KeyboardEvent) => {
    const { target } = event;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isComposing || isTyping(target)) return;
    if (document.querySelector('[aria-modal="true"], [role="menu"]')) return;
    const rows = [...document.querySelectorAll<HTMLElement>("[data-email-row]")];
    const focused = target instanceof Element ? target.closest("li")?.querySelector<HTMLElement>("[data-email-row]") ?? null : null;
    const index = focused ? rows.indexOf(focused) : -1;
    const key = event.key.toLowerCase();
    if (key === "arrowdown" || key === "arrowup") {
      // Fuera de la lista las flechas siguen desplazando el correo.
      if (event.shiftKey || (index === -1 && (openId || target !== document.body))) return;
      const next = rows[index === -1 ? 0 : index + (key === "arrowdown" ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      next.focus();
      return;
    }
    const open = openDetail?.status === "ready" ? openDetail.email : null;
    if (key === "c") {
      event.preventDefault();
      openNewComposeRef.current();
    } else if (key === "/") {
      const search = document.getElementById("mail-search");
      if (!search?.getClientRects().length) return;
      event.preventDefault();
      search.focus();
    } else if (key === "r" && open && open.type !== "DRAFT" && !open.isSpam && !isPendingSend(open)) {
      event.preventDefault();
      void (open.type === "SENT" ? openFollowUp(open) : openReply(open));
    } else if (key === "e") {
      const email: Actionable | null = (index === -1 ? undefined : emails.find((item) => item.id === focused?.dataset.emailRow)) ?? open;
      if (!email || email.type === "DRAFT" || email.isArchived || email.isSpam) return;
      event.preventDefault();
      const next = index === -1 ? null : rows[index + 1] ?? rows[index - 1];
      void archive(email).then(() => {
        if (document.activeElement === document.body) next?.focus();
      });
    }
  };
  const shortcutRef = useRef(onShortcut);
  useEffect(() => {
    shortcutRef.current = onShortcut;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Una sola parada de Tab en la lista: la última fila enfocada, la abierta o la primera.
  const [focusedRow, setFocusedRow] = useState<string | null>(null);
  const tabStopId = [focusedRow, openId].find((id) => id && emails.some((e) => e.id === id)) ?? emails[0]?.id;

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);
  const lastSyncLabel = formatLastEmailSync(lastSyncedAt);
  const noReception = companiesReady && folder === "inbox" && !query && (selectedCompany ? !selectedCompany.imapHost : !companies.some((c) => c.imapHost));
  const countLabel = !current || current.status === "error" ? "" : query ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} ${total === 1 ? "correo" : "correos"}`;

  const composer = isComposing && (
    <>
            {/* Header */}
            <div className="px-5 py-3 border-b border-line flex items-center justify-between gap-3 shrink-0">
              <h2 id="compose-title" className="min-w-0 truncate text-sm font-semibold text-text-primary">
                {COMPOSE_TITLE[composeKind]}
              </h2>
              {/* Right side: AI button + close */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setShowAiDraft((v) => !v); setAiResult(null); }}
                  aria-expanded={showAiDraft}
                  className={`flex min-h-11 lg:min-h-10 items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-control transition-colors ${
                    showAiDraft
                      ? "bg-surface-sidebar text-action-ink font-medium"
                      : "bg-surface-sidebar text-text-secondary hover:bg-nav-hover hover:text-text-primary"
                  }`}
                >
                  <HugeiconsIcon icon={SparklesIcon} size={13} className={showAiDraft ? "text-action-ink" : undefined} />
                  Redactar con IA
                </button>
                <button
                  onClick={() => void finishCompose()}
                  type="button"
                  aria-label="Guardar y cerrar"
                  title="Guardar y cerrar"
                  className="inline-flex size-11 lg:size-10 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSend}
              // Intro en «Para» o «Asunto» no envía: un correo solo sale con el botón.
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
              }}
              noValidate
              className="flex-1 overflow-y-auto flex flex-col"
            >
              {/* AI Draft Panel */}
              {showAiDraft && (
                <div className="px-5 py-4 border-b border-line bg-surface-sidebar">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <HugeiconsIcon icon={SparklesIcon} size={14} className="text-action-ink" />
                      <span className="text-xs font-semibold text-action-ink">Redactar con IA</span>
                    </div>
                    <ModelSelector value={aiModelId} onChange={setAiModelId} disabled={aiLoading} />
                  </div>
                  {aiReplyTo && <p className="mb-2 text-xs text-text-secondary">Lee el correo {composeKind === "followup" ? "que enviaste" : "que respondes"}. Revisa el texto antes de enviarlo.</p>}
                  <textarea
                    rows={2}
                    aria-label="Qué quieres comunicar"
                    placeholder={aiReplyTo ? "Opcional: qué quieres contestar. Ej.: acepto, pero la próxima semana" : "Describe lo que quieres comunicar. Ej.: seguimiento a la propuesta de la semana pasada"}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="w-full text-sm border border-line rounded-control px-3 py-2 bg-surface-elevated focus:outline-none focus:border-focus resize-none text-text-primary placeholder:text-text-secondary"
                  />
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-1">
                      {(["formal", "casual", "friendly"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setAiTone(t)}
                          aria-pressed={aiTone === t}
                          className={`min-h-11 lg:min-h-10 text-xs px-2.5 py-1 rounded-control transition-colors capitalize ${
                            aiTone === t
                              ? "bg-action-primary text-action-primary-foreground"
                              : "bg-surface-elevated text-text-secondary hover:bg-nav-hover"
                          }`}
                        >
                          {t === "formal" ? "Formal" : t === "casual" ? "Casual" : "Amigable"}
                        </button>
                      ))}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAiDraft}
                      disabled={!canDraftWithAi}
                      loading={aiLoading}
                    >
                      {!aiLoading && <HugeiconsIcon icon={SparklesIcon} size={12} />}
                      {aiLoading ? "Generando…" : aiReplyTo && !aiPrompt.trim() ? (composeKind === "followup" ? "Proponer seguimiento" : "Proponer respuesta") : "Generar"}
                    </Button>
                  </div>
                  {/* Result */}
                  {aiResult && (
                    <div className="mt-3 border border-line rounded-control bg-surface-elevated overflow-hidden">
                      <div className="px-3 py-2 border-b border-line">
                        <p className="text-xs text-text-secondary">Asunto: <span className="text-text-primary font-medium">{aiResult.subject}</span></p>
                      </div>
                      <div className="px-3 py-2 max-h-28 overflow-y-auto">
                        <p className="text-xs text-text-secondary whitespace-pre-wrap">{htmlToPlain(aiResult.body)}</p>
                      </div>
                      <div className="px-3 py-2 border-t border-line flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={insertAiResult}
                        >
                          Insertar
                        </Button>
                        <button
                          type="button"
                          onClick={handleAiDraft}
                          disabled={aiLoading}
                          className="min-h-11 lg:min-h-10 text-xs bg-surface-sidebar text-text-secondary hover:text-text-primary px-3 py-1.5 rounded-control hover:bg-nav-hover transition-colors"
                        >
                          Regenerar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {!showFields && (
                <div className="flex items-center gap-2 border-b border-line px-5 py-1 text-xs text-text-secondary">
                  <p className="min-w-0 flex-1 truncate">
                    Para: <span className="text-text-primary">{composeData.to}</span>
                    {composeData.cc && <> · CC: <span className="text-text-primary">{composeData.cc}</span></>}
                    {" · "}Desde {companies.find((c) => c.id === composeData.companyId)?.name}
                  </p>
                  <button type="button" onClick={() => { setShowFields(true); setTimeout(() => contactInputRef.current?.focus()); }} className="min-h-11 shrink-0 rounded-control px-2 font-medium hover:bg-nav-hover hover:text-text-primary lg:min-h-8">
                    Cambiar
                  </button>
                </div>
              )}
              {showFields && <div className="flex flex-col divide-y divide-line px-5">
                {/* Company selector */}
                <div className={FIELD_ROW}>
                  <label htmlFor="compose-account" className="text-xs text-text-secondary w-16 shrink-0">Cuenta</label>
                  <select
                    id="compose-account"
                    value={composeData.companyId}
                    {...fieldError("compose-account")}
                    onChange={(e) => editField({ companyId: e.target.value })}
                    className="flex-1 text-sm bg-transparent focus:outline-none text-text-primary"
                  >
                    <option value="" disabled>Elige la cuenta de envío</option>
                    {companies
                      .filter((c) => c.smtpHost)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                {/* To — with contact autocomplete */}
                <div className={`relative ${FIELD_ROW}`}>
                  <label htmlFor="compose-to" className="text-xs text-text-secondary w-16 shrink-0">Para</label>
                  <div className="min-w-0 flex-1">
                    <input
                      id="compose-to"
                      ref={contactInputRef}
                      type="text"
                      inputMode="email"
                      autoComplete="off"
                      role="combobox"
                      aria-expanded={contactMatches.length > 0}
                      aria-controls="compose-contacts"
                      aria-autocomplete="list"
                      aria-activedescendant={contactMatches[contactIndex] ? `compose-contact-${contactMatches[contactIndex].id}` : undefined}
                      placeholder="nombre@empresa.com"
                      {...fieldError("compose-to")}
                      value={composeData.to}
                      onChange={(e) => {
                        editField({ to: e.target.value });
                        setContactIndex(-1);
                        setShowContactDropdown(true);
                      }}
                      onBlur={() => setShowContactDropdown(false)}
                      onKeyDown={(e) => {
                        if (contactMatches.length === 0) return;
                        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                          e.preventDefault();
                          const step = e.key === "ArrowDown" ? 1 : -1;
                          setContactIndex((i) => (i + step + contactMatches.length) % contactMatches.length);
                        } else if (e.key === "Enter" && contactMatches[contactIndex]) {
                          e.preventDefault();
                          pickContact(contactMatches[contactIndex].email!);
                        } else if (e.key === "Escape") {
                          // Cierra solo la lista, no el redactor.
                          e.stopPropagation();
                          setShowContactDropdown(false);
                        }
                      }}
                      className="w-full text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary"
                    />
                    {contactMatches.length > 0 && (
                      <div
                        ref={contactDropdownRef}
                        id="compose-contacts"
                        role="listbox"
                        aria-label="Contactos"
                        className="crm-floating-menu absolute inset-x-3 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-surface border border-line bg-surface-elevated p-1"
                      >
                        {contactMatches.map((c, index) => (
                          <div
                            key={c.id}
                            id={`compose-contact-${c.id}`}
                            role="option"
                            aria-selected={index === contactIndex}
                            // mousedown: elegir antes de que el campo pierda el foco y cierre la lista.
                            onMouseDown={(e) => {
                              e.preventDefault();
                              pickContact(c.email!);
                            }}
                            className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-control px-3 py-1.5 text-left ${index === contactIndex ? "bg-nav-active" : "hover:bg-nav-hover"}`}
                          >
                            <span className="truncate text-sm font-medium text-text-primary">{c.firstName} {c.lastName || ""}</span>
                            <span className="break-all text-xs text-text-secondary">{c.email}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {!showCc && (
                    <button type="button" onClick={() => setShowCc(true)} className="min-h-11 lg:min-h-10 shrink-0 rounded-control px-2 py-1 text-xs font-medium text-text-secondary hover:bg-nav-hover hover:text-text-primary">
                      Añadir CC
                    </button>
                  )}
                </div>
                {/* CC */}
                {showCc && <div className={FIELD_ROW}>
                  <label htmlFor="compose-cc" className="text-xs text-text-secondary w-16 shrink-0">CC</label>
                  <input
                    id="compose-cc"
                    type="text"
                    autoComplete="off"
                    placeholder="Varias direcciones, separadas por comas"
                    value={composeData.cc}
                    {...fieldError("compose-cc")}
                    onChange={(e) => editField({ cc: e.target.value })}
                    className="flex-1 text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary"
                  />
                </div>}
                {/* Subject */}
                <div className={FIELD_ROW}>
                  <label htmlFor="compose-subject" className="text-xs text-text-secondary w-16 shrink-0">Asunto</label>
                  <input
                    id="compose-subject"
                    type="text"
                    placeholder="De qué trata"
                    value={composeData.subject}
                    {...fieldError("compose-subject")}
                    onChange={(e) => editField({ subject: e.target.value })}
                    className="flex-1 text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary"
                  />
                </div>
              </div>}

              {/* Body with write/preview toggle */}
              <div className="flex-1 px-5 pt-3 pb-2 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="compose-body" className="text-xs text-text-secondary">Mensaje</label>
                  <div className="flex items-center gap-0.5 bg-surface-sidebar p-1 rounded-control">
                    <button
                      type="button"
                      onClick={() => setPreviewCompose(false)}
                      aria-pressed={!previewCompose}
                      className={`flex min-h-11 lg:min-h-8 items-center gap-1.5 px-2.5 py-1 rounded-control text-xs font-medium transition-colors ${
                        !previewCompose ? "bg-surface-elevated text-text-primary" : "bg-nav-hover text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <HugeiconsIcon icon={PencilEdit01Icon} size={12} aria-hidden="true" />
                      Escribir
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewCompose(true)}
                      aria-pressed={previewCompose}
                      className={`flex min-h-11 lg:min-h-8 items-center gap-1.5 px-2.5 py-1 rounded-control text-xs font-medium transition-colors ${
                        previewCompose ? "bg-surface-elevated text-text-primary" : "bg-nav-hover text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <HugeiconsIcon icon={ViewIcon} size={12} />
                      Vista previa
                    </button>
                  </div>
                </div>

                {!previewCompose ? (
                  <textarea
                    id="compose-body"
                    ref={bodyRef}
                    placeholder="Escribe tu mensaje aquí…"
                    rows={inline ? 5 : 9}
                    value={composeData.bodyHtml}
                    {...fieldError("compose-body")}
                    onChange={(e) => editField({ bodyHtml: e.target.value })}
                    className="w-full text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary resize-none"
                  />
                ) : (
                  <div className="w-full rounded-control border border-line overflow-hidden bg-[#ffffff]" style={{ minHeight: "200px" }}>
                    {composeData.bodyHtml.trim() || quoteHtml ? (
                      <iframe
                        srcDoc={mailDocument(composeHtml(composeData.bodyHtml, quoteHtml))}
                        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                        className="w-full border-0"
                        style={{ height: "260px" }}
                        title="Previsualización del correo"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full py-10 text-text-secondary gap-2" style={{ minHeight: "200px" }}>
                        <HugeiconsIcon icon={ViewIcon} size={24} className="opacity-40" />
                        <span className="text-xs">Escribe el mensaje para ver cómo llegará</span>
                      </div>
                    )}
                  </div>
                )}
                {/* La cita va aparte: se ve, se puede quitar y nunca aparece como código en el mensaje. */}
                {quoteHtml && !previewCompose && (
                  <div className="flex items-start gap-2 border-t border-line pt-2">
                    <details className="group min-w-0 flex-1">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-xs [&::-webkit-details-marker]:hidden font-medium text-text-secondary hover:text-text-primary lg:min-h-8">
                        Ver el correo {composeKind === "forward" ? "que reenvías" : "original"} (se incluye al final)
                        <HugeiconsIcon icon={ArrowDown01Icon} size={12} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                      </summary>
                      <iframe srcDoc={mailDocument(quoteHtml)} sandbox="allow-popups allow-popups-to-escape-sandbox" title="Correo original citado" className="mt-1 h-52 w-full rounded-control border border-line bg-[#ffffff]" />
                    </details>
                    {composeKind !== "forward" && (
                      <button type="button" onClick={() => setQuoteHtml("")} className="min-h-11 shrink-0 rounded-control px-2 text-xs font-medium text-text-secondary hover:bg-nav-hover hover:text-text-primary lg:min-h-8">
                        No incluirlo
                      </button>
                    )}
                  </div>
                )}
              </div>

              {loadingFiles && <p role="status" className="px-5 pb-3 text-xs text-text-secondary">Cargando los adjuntos…</p>}

              {/* Attachments */}
              {attachments.length > 0 && (
                <div className="px-5 pb-3 flex flex-wrap gap-2">
                  {attachments.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      className="flex items-center gap-2 px-3 py-1.5 bg-surface-sidebar border border-line rounded-control text-xs text-text-primary"
                    >
                      <HugeiconsIcon icon={FileAttachmentIcon} size={13} className="text-text-secondary" aria-hidden="true" />
                      <span className="max-w-[180px] truncate">{file.name}</span>
                      <span className="text-text-secondary">{formatFileSize(file.size)}</span>
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-text-secondary flex size-11 items-center justify-center rounded-control hover:text-danger transition-colors lg:size-6"
                        title="Quitar adjunto"
                        aria-label={`Quitar ${file.name}`}
                      >
                        <HugeiconsIcon icon={Cancel01Icon} size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <p role="status" className="min-h-6 px-5 pb-2 text-xs text-text-secondary">
                {draftStatus === "saving" ? "Guardando…" : draftStatus === "saved" ? "Guardado en Borradores" : draftStatus === "error" ? (
                  <span className="text-danger">
                    No se pudo guardar.{" "}
                    <button type="button" onClick={() => void saverRef.current?.save()} className="font-semibold underline underline-offset-2 max-lg:min-h-0! max-lg:py-2">Reintentar</button>
                  </span>
                ) : !composeData.companyId ? "Elige la cuenta y se guardará solo." : null}
              </p>
              {/* Error y hora van en el pie, siempre a la vista junto a «Enviar». */}
              <div className="sticky bottom-0 z-10 flex shrink-0 flex-col gap-2 border-t border-line bg-[color-mix(in_srgb,var(--color-surface-sidebar)_50%,var(--color-surface-elevated))] px-3 py-3 sm:px-5">
                {composeError && <p id="compose-error" role="alert" className="text-sm font-medium text-danger">{composeError}</p>}
                {showSchedulePicker && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                    <label htmlFor="compose-schedule">Enviar el</label>
                    <input
                      type="datetime-local"
                      value={composeData.scheduledAt}
                      id="compose-schedule"
                      min={toLocalInput(new Date(Date.now() + 60_000))}
                      {...fieldError("compose-schedule")}
                      onChange={(e) => editField({ scheduledAt: e.target.value })}
                      className="min-h-11 rounded-control border border-line bg-surface-elevated px-2 py-1.5 text-sm text-text-primary lg:min-h-10"
                    />
                    {composeData.scheduledAt && <span>{formatWhen(composeData.scheduledAt)}, hora de este dispositivo</span>}
                    <button type="button" onClick={clearSchedule} className="ml-auto min-h-11 rounded-control px-2 font-medium hover:bg-nav-hover hover:text-text-primary lg:min-h-10">
                      Quitar hora
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void discardCompose()}
                    disabled={isSending}
                    className="min-h-11 lg:min-h-10 rounded-control bg-surface-elevated px-3 py-2 text-sm text-text-secondary hover:bg-nav-hover hover:text-text-primary transition-colors"
                  >
                    Descartar
                  </button>
                  <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFilesSelected} />
                  {/* En móvil no caben los textos: van en un menú, nunca como iconos sueltos. */}
                  <div className="sm:hidden">
                    <ActionMenu
                      portal
                      label="Adjuntar o programar"
                      triggerLabel="Opciones"
                      items={[
                        { key: "attach", label: "Adjuntar archivos", icon: FileAttachmentIcon, onSelect: () => fileInputRef.current?.click() },
                        ...(showSchedulePicker ? [] : [{ key: "schedule", label: "Programar envío", icon: Clock01Icon, onSelect: openSchedule }]),
                      ]}
                    />
                  </div>
                  <button type="button" title="Adjuntar archivos (máx. 10 MB c/u, 20 MB total)" onClick={() => fileInputRef.current?.click()} className={FOOT_BUTTON}>
                    <HugeiconsIcon icon={FileAttachmentIcon} size={14} aria-hidden="true" />
                    Adjuntar
                  </button>
                  <span className="flex-1" />
                  {!showSchedulePicker && (
                    <button type="button" id="compose-schedule-open" onClick={openSchedule} className={FOOT_BUTTON}>
                      <HugeiconsIcon icon={Clock01Icon} size={14} aria-hidden="true" />
                      Programar
                    </button>
                  )}
                  <Button type="submit" disabled={isSending || loadingFiles}>
                    <HugeiconsIcon icon={showSchedulePicker ? Clock01Icon : SentIcon} size={14} aria-hidden="true" />
                    {isSending
                      ? showSchedulePicker ? "Programando…" : "Enviando…"
                      : showSchedulePicker ? "Programar" : "Enviar"}
                  </Button>
                </div>
              </div>
            </form>
    </>
  );

  return (
    <>
      <div data-mail className="flex min-h-0 flex-1 overflow-hidden bg-surface-app font-sans">
        <section
          aria-label={FOLDER_LABEL[folder]}
          className={`w-full shrink-0 flex-col overflow-hidden border-line bg-surface-elevated lg:w-72 xl:w-88 lg:border-r ${openId ? "hidden lg:flex" : "flex"}`}
        >
          <div className="shrink-0 border-b border-line px-4 py-3">
            <div className="relative">
              <HugeiconsIcon icon={Search01Icon} size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <input
                id="mail-search"
                type="search"
                aria-label={`Buscar en ${FOLDER_LABEL[folder]}`}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={`Buscar en ${FOLDER_LABEL[folder]}`}
                className="min-h-11 w-full rounded-control border border-line bg-surface-elevated pl-9 pr-3 text-sm text-text-primary placeholder:text-text-secondary lg:min-h-10"
              />
            </div>
            <div className="mt-2 flex min-h-4 flex-wrap items-center gap-x-1.5 text-xs text-text-secondary" aria-live="polite">
              {selectedCompany && <span>{selectedCompany.name} ·</span>}
              {countLabel && <span>{countLabel} ·</span>}
              {isSyncing ? (
                <span>Actualizando…</span>
              ) : syncFailed ? (
                <span className="text-danger">
                  No se pudo actualizar.{" "}
                  <button type="button" onClick={() => void handleSync()} className="font-semibold underline underline-offset-2 max-lg:min-h-0! max-lg:py-2">Reintentar</button>
                </span>
              ) : lastSyncLabel ? (
                <span>Actualizado {lastSyncLabel}</span>
              ) : null}
            </div>
          </div>

          <div className="crm-mobile-bottom-clearance flex-1 overflow-y-auto">
            {!current ? (
              <EmailRowsSkeleton />
            ) : current.status === "error" ? (
              <ErrorState title={`No se pudieron cargar los correos de ${FOLDER_LABEL[folder]}`} onRetry={() => void loadEmails("fresh")} />
            ) : emails.length === 0 ? (
              query ? (
                <EmptyState title={`Nada coincide con «${query}»`} body={`Se buscó en ${FOLDER_LABEL[folder]}: personas, asunto y texto.`} action={<Button variant="outline" size="sm" onClick={clearSearch}>Quitar la búsqueda</Button>} />
              ) : noReception ? (
                <EmptyState
                  title={selectedCompany ? `${selectedCompany.name} aún no recibe correos` : "Conecta tu correo"}
                  body={selectedCompany ? "Esta cuenta solo tiene configurado el envío. Añade los datos de recepción." : "Verás aquí lo que llega a tus cuentas y podrás responder sin salir del CRM."}
                  action={<Button size="sm" onClick={() => setAccountDialog({ companyId: selectedCompany?.id ?? accounts[0]?.id ?? null })}>{selectedCompany || accounts[0] ? "Configurar recepción" : "Conectar cuenta"}</Button>}
                />
              ) : (
                <EmptyState
                  title={EMPTY_FOLDER[folder].title}
                  body={EMPTY_FOLDER[folder].body}
                  action={
                    folder === "inbox" ? (
                      <Button variant="outline" size="sm" onClick={() => void handleSync()} loading={isSyncing}>Actualizar ahora</Button>
                    ) : folder === "drafts" || folder === "sent" ? (
                      <Button variant="outline" size="sm" onClick={() => openNewComposeRef.current()}>Redactar</Button>
                    ) : undefined
                  }
                />
              )
            ) : (
              <>
                <ul>
                  {emails.map((email) => (
                    <EmailRow
                      key={email.id}
                      email={email}
                      selected={openId === email.id}
                      showAccount={!selectedCompanyId && accounts.length > 1}
                      tabStop={email.id === tabStopId}
                      onFocus={() => setFocusedRow(email.id)}
                      onOpen={() => void openEmail(email.id)}
                      actions={[...moveActions(email), ...secondaryActions(email), deleteAction(email)]}
                    />
                  ))}
                </ul>
                {total > emails.length && (
                  <div className="flex flex-col items-center gap-2 px-4 py-4 text-center">
                    <p className="text-xs text-text-secondary">Se muestran {emails.length} de {total}</p>
                    {limitRef.current < 500 ? (
                      <Button variant="outline" size="sm" onClick={() => void loadEmails("more")} loading={loadingMore}>Cargar más</Button>
                    ) : (
                      <p className="text-xs text-text-secondary">Usa la búsqueda para llegar a los anteriores.</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        <div ref={readerRef} tabIndex={-1} className={`min-w-0 flex-1 flex-col overflow-hidden bg-surface-app outline-none! ${openId ? "flex" : "hidden lg:flex"}`}>
          {!openId ? (
            <div className="flex flex-1 flex-col items-center justify-center">
              <HugeiconsIcon icon={Mail01Icon} size={32} className="text-text-secondary opacity-40" aria-hidden="true" />
              <p className="mt-3 text-sm text-text-secondary">Elige un correo para leerlo aquí</p>
              <p className="mt-1 text-xs text-text-secondary">↑ ↓ para moverte, Intro para abrirlo y ? para ver los atajos</p>
            </div>
          ) : !openDetail ? (
            <EmailReaderSkeleton onClose={() => void closeEmail()} />
          ) : openDetail.status === "error" ? (
            <EmailReaderError onRetry={() => { setDetail(null); setDetailAttempt((n) => n + 1); }} onClose={() => void closeEmail()} />
          ) : (
            <EmailReader
              key={openDetail.id}
              email={openDetail.email}
              onClose={() => void closeEmail()}
              onReply={() => void openReply(openDetail.email)}
              onFollowUp={() => void openFollowUp(openDetail.email)}
              onEditDraft={() => void openDraft(openDetail.email)}
              onArchive={() => void archive(openDetail.email)}
              onRestore={() => void restore(openDetail.email)}
              onDelete={() => void remove(openDetail.email)}
              onCancelSchedule={() => void cancelSchedule(openDetail.email.id)}
              menu={[...replyActions(openDetail.email), ...secondaryActions(openDetail.email)]}
              context={<MailContextBar email={openDetail.email} className={inline ? "max-xl:hidden" : ""} />}
              thread={openDetail.email.type !== "DRAFT" && <MailThread key={threadVersion} emailId={openDetail.id} onOpen={(email) => void openFromThread(email)} />}
              composer={inline && !closing && (
                <section
                  aria-labelledby="compose-title"
                  data-mail-composer
                  onKeyDown={(e) => {
                    if (e.key !== "Escape" || e.defaultPrevented) return;
                    e.preventDefault();
                    void finishCompose();
                  }}
                  className={`flex shrink-0 flex-col overflow-hidden border-t border-line bg-surface-elevated max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[60] max-lg:max-h-[65dvh] max-lg:pb-[env(safe-area-inset-bottom)] ${showSchedulePicker ? "lg:max-h-[58vh]" : "lg:max-h-[45vh]"} xl:max-h-[55vh]`}
                >
                  {composer}
                </section>
              )}
              compactMenu={[...replyActions(openDetail.email), ...moveActions(openDetail.email), ...secondaryActions(openDetail.email), deleteAction(openDetail.email)]}
            />
          )}
        </div>
      </div>

      {/* Compose Modal: todo menos responder va en una ventana. */}
      {isComposing && !inline && !(closing && composeInline) && (
        <div data-mail data-mail-composer className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-obsidian/45 p-2 sm:items-center sm:p-4">
          <div
            ref={composeDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-title"
            className="bg-surface-elevated rounded-surface overflow-hidden w-full max-w-2xl flex flex-col max-h-[85vh] border border-line"
          >
            {composer}
          </div>
        </div>
      )}

      {accountDialog && (
        <AccountDialog
          key={accountDialog.companyId ?? "nueva"}
          companyId={accountDialog.companyId}
          companies={companies}
          onClose={() => setAccountDialog(null)}
          onSaved={fetchCompanies}
          onRemoved={(companyId) => {
            if (selectedCompanyId === companyId) emailCtx.setSelectedCompanyId(null);
            void closeEmail();
            void fetchCompanies();
            void loadEmails("fresh");
            refreshUnread();
          }}
          onResync={(companyId) => void handleSync(true, companyId)}
        />
      )}
    </>
  );
}
