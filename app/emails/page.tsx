"use client";

import EmailFrame from "@/src/components/EmailFrame";
import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  MoreHorizontalIcon,
  InboxIcon,
  SentIcon,
  ArchiveIcon,
  Refresh01Icon,
  PencilEdit01Icon,
  Delete01Icon,
  Archive01Icon,
  MailReplyIcon,
  Cancel01Icon,
  Mail01Icon,
  Settings01Icon,
  ViewIcon,
  ViewOffIcon,
  Building04Icon,
  SourceCodeIcon,
  Clock01Icon,
  SparklesIcon,
  Megaphone01Icon,
  SpamIcon,
  CheckmarkCircle02Icon,
  FileAttachmentIcon,
  Download01Icon,
  ArrowLeft01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useDialog } from "@/src/components/ui/useDialog";
import { useEmailContext, formatLastEmailSync } from "@/src/context/EmailContext";
import { useEmailSync } from "@/src/context/EmailSyncContext";
import { useHeader } from "@/src/context/HeaderContext";
import { useNotifications } from "@/src/context/NotificationContext";
import { useAi } from "@/src/hooks/useAi";
import ModelSelector from "@/app/assistant/[id]/_components/ModelSelector";
import { useStoredAiModel } from "@/src/hooks/useStoredAiModel";
import { ActionMenu, Button } from "@/src/components/ui";
import { useCreateIntent } from "@/src/hooks/useCreateIntent";

function sanitizeEmail(address: string | null | undefined, fallback = "desconocido"): string {
  if (!address) return fallback;
  if (address.includes("undefined") || address.includes("null")) return fallback;
  return address;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function withExternalLinks(html: string): string {
  if (!html) return html;
  if (/<head[\s>]/i.test(html)) {
    return html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}<base target="_blank">`);
  }
  return `<head><base target="_blank"></head>${html}`;
}

type Company = {
  id: string;
  name: string;
  smtpHost: string | null;
  imapHost: string | null;
  _count?: { emails: number };
};

type EmailSummary = {
  id: string;
  subject: string;
  fromAddress: string;
  fromName: string | null;
  toAddress: string;
  type: "RECEIVED" | "SENT" | "DRAFT";
  isRead: boolean;
  isArchived: boolean;
  isSpam: boolean;
  receivedAt: string;
  companyId: string;
  company: { id: string; name: string };
};

type EmailAttachmentInfo = {
  id: string;
  filename: string;
  contentType: string;
  size: number;
};

type EmailDetail = EmailSummary & {
  bodyHtml: string | null;
  bodyText: string | null;
  ccAddress: string | null;
  messageId: string | null;
  attachments: EmailAttachmentInfo[];
};

type Folder = "inbox" | "sent" | "drafts" | "archived" | "spam";

const FOLDERS: { key: Folder; label: string; icon: React.ReactNode }[] = [
  { key: "inbox", label: "Entrada", icon: <HugeiconsIcon icon={InboxIcon} size={15} /> },
  { key: "sent", label: "Enviados", icon: <HugeiconsIcon icon={SentIcon} size={15} /> },
  { key: "drafts", label: "Borradores", icon: <HugeiconsIcon icon={PencilEdit01Icon} size={15} /> },
  { key: "archived", label: "Archivados", icon: <HugeiconsIcon icon={Archive01Icon} size={15} /> },
  { key: "spam", label: "Spam", icon: <HugeiconsIcon icon={SpamIcon} size={15} /> },
];

export default function EmailsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-line border-t-action-primary rounded-full animate-spin" />
        </div>
      }
    >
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
  const { folder, selectedCompanyId, isSyncing, syncGeneration, lastSyncedAt } = emailCtx;
  const { syncNow } = useEmailSync();
  const { setConfig, resetState } = useHeader();
  const { modelId: aiModelId, setModelId: setAiModelId } = useStoredAiModel();

  const [selectedEmail, setSelectedEmail] = useState<EmailDetail | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);

  useEffect(() => {
    resetState();
  }, []);

  useEffect(() => {
    setConfig({
      title: FOLDERS.find((f) => f.key === folder)?.label,
      hideBarOnMobile: Boolean(selectedEmail),
      actions: [
        // Sin barra lateral (móvil y tableta): redactar y cambiar de carpeta desde la cabecera.
        { key: "compose", icon: PencilEdit01Icon, label: "Redactar", active: true, compactOnly: true, floating: true, onClick: () => openNewComposeRef.current() },
        {
          key: "folder",
          icon: InboxIcon,
          label: `Carpeta: ${FOLDERS.find((f) => f.key === folder)?.label ?? "Entrada"}`,
          compactOnly: true,
          menu: FOLDERS.map((f) => ({ label: f.label, onClick: () => emailCtx.setFolder(f.key) })),
        },
        {
          key: "sync",
          icon: Refresh01Icon,
          label: "Actualizar",
          disabled: isSyncing,
          spinning: isSyncing,
          menu: [
            { label: "Actualizar", onClick: () => handleSync(false) },
            { label: "Sincronizar todo el historial", onClick: () => handleSync(true) },
          ],
        },
        {
          key: "campaigns",
          icon: Megaphone01Icon,
          label: "Campañas de correo",
          href: "/campaigns",
        },
      ],
    });
    return () => setConfig({});
  }, [folder, isSyncing, Boolean(selectedEmail), selectedCompanyId, companies]);

  const [emails, setEmails] = useState<EmailSummary[]>([]);
  const [mailMenu, setMailMenu] = useState(false);
  // Correo nuevo en blanco. Con una sola cuenta de envío, ya queda elegida.
  const openNewComposeRef = useRef<() => void>(() => {});
  useCreateIntent("correo", () => openNewComposeRef.current());
  // Búsqueda en la carpeta cargada: remitente, destinatario o asunto, sin acentos ni mayúsculas.
  const [emailSearch, setEmailSearch] = useState("");
  const normText = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const emailQuery = normText(emailSearch.trim());
  const visibleEmails = emailQuery
    ? emails.filter((e) => normText(`${e.fromName ?? ""} ${e.fromAddress} ${e.toAddress} ${e.subject}`).includes(emailQuery))
    : emails;
  const [isLoadingEmails, setIsLoadingEmails] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [composeData, setComposeData] = useState({
    to: "",
    cc: "",
    subject: "",
    bodyHtml: "",
    companyId: "",
    scheduledAt: "",
  });
  const [isSending, setIsSending] = useState(false);
  // Borrador que se está editando en el compositor (null = correo nuevo).
  const [draftId, setDraftId] = useState<string | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewCompose, setPreviewCompose] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  // Contact autocomplete
  type ContactOption = { id: string; firstName: string; lastName: string | null; email: string | null };
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [showContactDropdown, setShowContactDropdown] = useState(false);
  const contactInputRef = useRef<HTMLInputElement>(null);
  const contactDropdownRef = useRef<HTMLDivElement>(null);
  const [showImapModal, setShowImapModal] = useState(false);
  const [showAiDraft, setShowAiDraft] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiTone, setAiTone] = useState<"formal" | "casual" | "friendly">("formal");
  const [aiResult, setAiResult] = useState<{ subject: string; body: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [imapForm, setImapForm] = useState({
    imapHost: "",
    imapPort: "993",
    imapUser: "",
    imapPass: "",
    imapSecure: true,
    smtpHost: "",
    smtpPort: "465",
    smtpUser: "",
    smtpPass: "",
    smtpFromEmail: "",
    smtpSecure: true,
  });
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isRemovingAccount, setIsRemovingAccount] = useState(false);
  const [configCompanyId, setConfigCompanyId] = useState<string | null>(null);

  const { setPageContext } = useAi();
  useEffect(() => {
    setPageContext({ page: "email", label: "Vista de emails" });
    return () => setPageContext(null);
  }, []);

  const fetchCompanies = useCallback(async () => {
    try {
      const res = await fetch("/api/companies");
      if (res.ok) {
        const data = await res.json();
        setCompanies(data);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  // Deep link: /emails?box=sent&company=... or /emails?compose=true&to=...&subject=...&body=...
  const urlInitialized = useRef(false);
  useEffect(() => {
    if (urlInitialized.current) return;
    urlInitialized.current = true;
    const box = searchParams.get("box");
    const company = searchParams.get("company");
    if (box === "sent" || box === "drafts" || box === "archived" || box === "spam") {
      emailCtx.setFolder(box);
    }
    if (company) {
      emailCtx.setSelectedCompanyId(company);
    }
    if (searchParams.get("compose") === "true") {
      const to = searchParams.get("to") ?? "";
      const subject = searchParams.get("subject") ?? "";
      const body = searchParams.get("body") ?? "";
      setComposeData((p) => ({ ...p, to, subject, bodyHtml: body }));
      setDraftId(null);
      setAttachments([]);
      setIsComposing(true);
      loadContacts();
    }
  }, [searchParams, emailCtx.setFolder, emailCtx.setSelectedCompanyId]);

  // ── Sync state into EmailContext so Sidebar can display/control it ──────────
  useEffect(() => { emailCtx.setCompanies(companies); }, [companies]);
  useEffect(() => {
    const unread = emails.filter((e) => !e.isRead && e.type === "RECEIVED").length;
    emailCtx.setUnreadCount(unread);
  }, [emails]);

  // Register compose callback into context
  useEffect(() => {
    emailCtx.setOnCompose(() => openNewComposeRef.current());
  }, [emailCtx.selectedCompanyId]);

  // Dismiss contact dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        contactDropdownRef.current &&
        !contactDropdownRef.current.contains(e.target as Node) &&
        contactInputRef.current &&
        !contactInputRef.current.contains(e.target as Node)
      ) {
        setShowContactDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchEmails = useCallback(async (background = false) => {
    if (!background) {
      setIsLoadingEmails(true);
      setSelectedEmail(null);
    }
    try {
      const params = new URLSearchParams({ folder });
      if (selectedCompanyId) params.set("companyId", selectedCompanyId);
      const res = await fetch(`/api/emails?${params}`);
      if (res.ok) {
        const data = await res.json();
        setEmails(data.emails || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (!background) setIsLoadingEmails(false);
    }
  }, [folder, selectedCompanyId]);

  useEffect(() => {
    // Carga inicial
    fetchEmails(false);

    // Relee la BD periódicamente solo con la pestaña visible (el IMAP lo dispara EmailSyncContext / cron-job.org)
    const intervalIds = setInterval(() => {
      if (document.visibilityState === "visible") fetchEmails(true);
    }, 60 * 1000);

    return () => clearInterval(intervalIds);
  }, [fetchEmails]);

  // Refrescar lista tras sync IMAP (manual o automático)
  useEffect(() => {
    if (syncGeneration === 0) return;
    fetchEmails(true);
  }, [syncGeneration, fetchEmails]);

  const openEmail = async (email: EmailSummary) => {
    setIsLoadingDetail(true);
    try {
      const res = await fetch(`/api/emails/${email.id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedEmail(data);
        syncSeen(data.seenNotificationIds);
        // Update local read state
        setEmails((prev) =>
          prev.map((e) => (e.id === email.id ? { ...e, isRead: true } : e))
        );
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleArchive = async (emailId: string) => {
    try {
      const res = await fetch(`/api/emails/${emailId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: true }),
      });
      if (res.ok) {
        syncSeen((await res.json().catch(() => ({}))).seenNotificationIds);
        setEmails((prev) => prev.filter((e) => e.id !== emailId));
        if (selectedEmail?.id === emailId) setSelectedEmail(null);
        addToast("Correo archivado.", "success");
      }
    } catch (e) {
      addToast("Error al archivar.", "error");
    }
  };

  const handleToggleSpam = async (emailId: string, isSpam: boolean) => {
    try {
      const res = await fetch(`/api/emails/${emailId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSpam }),
      });
      if (res.ok) {
        syncSeen((await res.json().catch(() => ({}))).seenNotificationIds);
        setEmails((prev) => prev.filter((e) => e.id !== emailId));
        if (selectedEmail?.id === emailId) setSelectedEmail(null);
        addToast(isSpam ? "Correo marcado como spam." : "Correo movido a la bandeja de entrada.", "success");
      }
    } catch (e) {
      addToast(isSpam ? "Error al marcar como spam." : "Error al mover a la bandeja de entrada.", "error");
    }
  };

  const handleDelete = async (emailId: string) => {
    const ok = await confirm({
      title: "Eliminar correo",
      description: "¿Estás seguro de que quieres eliminar este correo? No volverá a aparecer al sincronizar.",
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/emails/${emailId}`, { method: "DELETE" });
      if (res.ok) {
        syncSeen((await res.json().catch(() => ({}))).seenNotificationIds);
        setEmails((prev) => prev.filter((e) => e.id !== emailId));
        if (selectedEmail?.id === emailId) setSelectedEmail(null);
        addToast("Correo eliminado.", "success");
      } else {
        const data = await res.json().catch(() => ({}));
        addToast(data.error || "Error al eliminar.", "error");
      }
    } catch (e) {
      addToast("Error al eliminar.", "error");
    }
  };

  const handleToggleRead = async (email: EmailSummary) => {
    try {
      const res = await fetch(`/api/emails/${email.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isRead: !email.isRead }),
      });
      if (res.ok) {
        syncSeen((await res.json().catch(() => ({}))).seenNotificationIds);
        setEmails((prev) =>
          prev.map((e) => (e.id === email.id ? { ...e, isRead: !email.isRead } : e))
        );
        if (selectedEmail?.id === email.id) {
          setSelectedEmail((prev) => prev ? { ...prev, isRead: !email.isRead } : prev);
        }
      }
    } catch (e) {
      addToast("Error al actualizar.", "error");
    }
  };

  const handleSync = async (reset = false) => {
    // Check if the target company (or any company) has IMAP configured
    const targetCompany = selectedCompanyId ? companies.find((c) => c.id === selectedCompanyId) : null;
    const hasImap = targetCompany ? !!targetCompany.imapHost : companies.some((c) => c.imapHost);
    if (!hasImap) {
      const company = targetCompany || companies[0];
      addToast("Configura el servidor IMAP para poder recibir correos.", "error");
      if (company) openConfig(company);
      return;
    }

    const result = await syncNow({ reset, companyId: selectedCompanyId });
    if (result.status === "done") {
      addToast(
        result.newEmailsFetched > 0
          ? `${result.newEmailsFetched} correos nuevos sincronizados.`
          : "Bandeja al día, no hay correos nuevos.",
        "success"
      );
      if (result.errorDetails?.length) addToast(`Errores: ${result.errorDetails[0]}`, "error");
    } else if (result.status === "skipped") {
      if (result.reason === "no-imap") addToast("Configura el servidor IMAP para poder recibir correos.", "error");
      else if (result.reason === "busy") addToast("Ya hay una sincronización en curso.", "info");
      else addToast("Se sincronizó hace un momento. Espera 2 minutos para volver a actualizar.", "info");
    } else {
      addToast(result.message, "error");
    }
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(",")[1] || "");
      };
      reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
      reader.readAsDataURL(file);
    });

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB por archivo
    const MAX_TOTAL_SIZE = 20 * 1024 * 1024; // 20 MB en total
    const oversized = files.find((f) => f.size > MAX_FILE_SIZE);
    if (oversized) {
      addToast(`"${oversized.name}" supera el límite de 10 MB por archivo.`, "error");
      return;
    }
    const combined = [...attachments, ...files];
    const totalSize = combined.reduce((sum, f) => sum + f.size, 0);
    if (totalSize > MAX_TOTAL_SIZE) {
      addToast("El tamaño total de los adjuntos no puede superar 20 MB.", "error");
      return;
    }
    setAttachments(combined);
    e.target.value = "";
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSending(true);
    try {
      const attachmentPayload = await Promise.all(
        attachments.map(async (f) => ({
          filename: f.name,
          contentType: f.type || "application/octet-stream",
          data: await fileToBase64(f),
        }))
      );
      const res = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: composeData.companyId || selectedCompanyId,
          to: composeData.to,
          cc: composeData.cc || undefined,
          subject: composeData.subject,
          bodyHtml: composeData.bodyHtml,
          scheduledAt: composeData.scheduledAt || undefined,
          draftId: draftId || undefined,
          attachments: attachmentPayload.length > 0 ? attachmentPayload : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        addToast(data.scheduled ? "Correo programado exitosamente." : "Correo enviado exitosamente.", "success");
        setIsComposing(false);
        setPreviewCompose(false);
        setShowSchedulePicker(false);
        setComposeData({ to: "", cc: "", subject: "", bodyHtml: "", companyId: "", scheduledAt: "" });
        setDraftId(null);
        setAttachments([]);
        if (folder === "sent" || folder === "drafts") fetchEmails();
      } else {
        addToast(data.error || "Error al enviar.", "error");
      }
    } catch (e) {
      addToast("Error de conexión.", "error");
    } finally {
      setIsSending(false);
    }
  };

  openNewComposeRef.current = () => {
    const senders = companies.filter((c) => c.smtpHost);
    const companyId = emailCtx.selectedCompanyId || (senders.length === 1 ? senders[0].id : "");
    setComposeData({ to: "", cc: "", subject: "", bodyHtml: "", companyId, scheduledAt: "" });
    setDraftId(null);
    setAttachments([]);
    setPreviewCompose(false);
    setShowSchedulePicker(false);
    setIsComposing(true);
    loadContacts();
  };

  // Cerrar el redactor: si hay algo escrito, se pregunta antes de perderlo (Escape = seguir escribiendo).
  const composeDialogRef = useRef<HTMLDivElement>(null);
  const closeComposeNow = () => { setIsComposing(false); setPreviewCompose(false); setShowSchedulePicker(false); };
  const requestCloseCompose = async () => {
    const written = [composeData.to, composeData.cc, composeData.subject, composeData.bodyHtml].some((v) => v.trim()) || attachments.length > 0;
    if (!written) return closeComposeNow();
    const discard = await confirm({
      title: "¿Descartar este correo?",
      description: "Lo escrito se perderá. Si quieres conservarlo, usa «Guardar borrador».",
      confirmText: "Descartar",
      cancelText: "Seguir escribiendo",
      variant: "warning",
    });
    if (discard) closeComposeNow();
  };
  useDialog(composeDialogRef, isComposing, () => void requestCloseCompose());

  const loadContacts = () => {
    if (contacts.length === 0) {
      fetch("/api/contacts")
        .then((r) => r.json())
        .then((data: ContactOption[]) => setContacts(data.filter((c) => c.email)))
        .catch(() => {});
    }
  };

  // Guarda lo escrito como borrador (crea o actualiza). No envía nada.
  const handleSaveDraft = async () => {
    const companyId = composeData.companyId || selectedCompanyId;
    if (!companyId) {
      addToast("Elige desde qué empresa se guarda el borrador.", "error");
      return;
    }
    setIsSavingDraft(true);
    try {
      const payload = { to: composeData.to, cc: composeData.cc, subject: composeData.subject, bodyHtml: composeData.bodyHtml };
      const res = draftId
        ? await fetch(`/api/emails/${draftId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        : await fetch("/api/emails/drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, companyId }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        addToast(data.error || "No se pudo guardar el borrador.", "error");
        return;
      }
      addToast("Borrador guardado.", "success");
      setIsComposing(false);
      setPreviewCompose(false);
      setDraftId(null);
      setComposeData({ to: "", cc: "", subject: "", bodyHtml: "", companyId: "", scheduledAt: "" });
      setAttachments([]);
      if (folder === "drafts") fetchEmails();
    } catch {
      addToast("Error de conexión.", "error");
    } finally {
      setIsSavingDraft(false);
    }
  };

  const openDraft = (email: EmailDetail) => {
    setComposeData({
      to: email.toAddress,
      cc: email.ccAddress ?? "",
      subject: email.subject === "(sin asunto)" ? "" : email.subject,
      bodyHtml: email.bodyHtml || email.bodyText || "",
      companyId: email.companyId,
      scheduledAt: "",
    });
    setDraftId(email.id);
    setAttachments([]);
    setPreviewCompose(false);
    setShowSchedulePicker(false);
    setIsComposing(true);
    loadContacts();
  };

  const openReply = (email: EmailDetail) => {
    setComposeData({
      to: sanitizeEmail(email.fromAddress, ""),
      cc: "",
      subject: email.subject.startsWith("Re:") ? email.subject : `Re: ${email.subject}`,
      bodyHtml: `<br><br><hr><p><b>De:</b> ${email.fromName || email.fromAddress} &lt;${email.fromAddress}&gt;</p><p><b>Asunto:</b> ${email.subject}</p><div>${email.bodyHtml || email.bodyText || ""}</div>`,
      companyId: email.companyId,
      scheduledAt: "",
    });
    setDraftId(null);
    setAttachments([]);
    setPreviewCompose(false);
    setShowSchedulePicker(false);
    setIsComposing(true);
    loadContacts();
  };

  const openConfig = async (company: Company) => {
    setConfigCompanyId(company.id);
    // Load existing SMTP
    try {
      const smtpRes = await fetch(`/api/companies/${company.id}/smtp`);
      const imapRes = await fetch(`/api/companies/${company.id}/imap`);
      const smtp = smtpRes.ok ? await smtpRes.json() : {};
      const imap = imapRes.ok ? await imapRes.json() : {};
      setImapForm({
        imapHost: imap.imapHost || "",
        imapPort: String(imap.imapPort || 993),
        imapUser: imap.imapUser || "",
        imapPass: "",
        imapSecure: imap.imapSecure ?? true,
        smtpHost: smtp.smtpHost || "",
        smtpPort: String(smtp.smtpPort || 465),
        smtpUser: smtp.smtpUser || "",
        smtpPass: "",
        smtpFromEmail: smtp.smtpFromEmail || "",
        smtpSecure: smtp.smtpSecure ?? true,
      });
    } catch (e) {}
    setShowImapModal(true);
  };

  useEffect(() => {
    emailCtx.setOnSync((reset?: boolean) => handleSync(reset ?? false));
    emailCtx.setOnOpenConfig((company) => openConfig(company as Company));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, companies, fetchEmails]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configCompanyId) return;
    setIsSavingConfig(true);
    try {
      const [smtpRes, imapRes] = await Promise.all([
        fetch(`/api/companies/${configCompanyId}/smtp`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            smtpHost: imapForm.smtpHost,
            smtpPort: imapForm.smtpPort,
            smtpUser: imapForm.smtpUser,
            smtpPass: imapForm.smtpPass || undefined,
            smtpFromEmail: imapForm.smtpFromEmail,
            smtpSecure: imapForm.smtpSecure,
          }),
        }),
        fetch(`/api/companies/${configCompanyId}/imap`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imapHost: imapForm.imapHost,
            imapPort: imapForm.imapPort,
            imapUser: imapForm.imapUser,
            imapPass: imapForm.imapPass || undefined,
            imapSecure: imapForm.imapSecure,
          }),
        }),
      ]);

      if (smtpRes.ok && imapRes.ok) {
        addToast("Configuración guardada.", "success");
        setShowImapModal(false);
        fetchCompanies();
      } else {
        addToast("Error al guardar la configuración.", "error");
      }
    } catch (e) {
      addToast("Error de conexión.", "error");
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleRemoveMailAccount = async () => {
    if (!configCompanyId) return;
    const company = companies.find((c) => c.id === configCompanyId);
    const ok = await confirm({
      title: "Quitar cuenta de correo",
      description: `Se desconectará ${company?.name || "esta cuenta"} y se eliminarán todos los correos asociados. La empresa no se borra.`,
      confirmText: "Quitar y borrar correos",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!ok) return;
    setIsRemovingAccount(true);
    try {
      const res = await fetch(`/api/companies/${configCompanyId}/mail-account`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        addToast(data.error || "No se pudo quitar la cuenta.", "error");
        return;
      }
      setEmails((prev) => prev.filter((e) => e.companyId !== configCompanyId));
      if (selectedEmail?.companyId === configCompanyId) setSelectedEmail(null);
      setShowImapModal(false);
      await fetchCompanies();
      addToast("Cuenta desconectada y correos eliminados.", "success");
    } catch {
      addToast("Error de conexión.", "error");
    } finally {
      setIsRemovingAccount(false);
    }
  };

  const handleAiDraft = async () => {
    if (!aiPrompt.trim() || aiLoading) return;
    setAiLoading(true);
    setAiResult(null);
    try {
      const res = await fetch("/api/ai/draft-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt,
          recipientEmail: composeData.to || undefined,
          tone: aiTone,
          modelId: aiModelId,
        }),
      });
      const data = await res.json() as { subject?: string; body?: string; error?: string };
      if (!res.ok || !data.subject) {
        addToast(data.error ?? "Error al generar el borrador", "error");
        return;
      }
      setAiResult({ subject: data.subject, body: data.body ?? "" });
    } catch {
      addToast("Error de conexión al generar el borrador", "error");
    } finally {
      setAiLoading(false);
    }
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);
  const unread = emails.filter((e) => !e.isRead && e.type === "RECEIVED").length;
  const lastSyncLabel = formatLastEmailSync(lastSyncedAt);

  return (
    <>
      <div className="flex min-h-0 flex-1 overflow-hidden bg-surface-app font-sans">
        {/* Center: Email list */}
        <div
          className={`w-full shrink-0 flex-col overflow-hidden border-line bg-surface-elevated lg:w-80 lg:border-r ${
            selectedEmail ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Header */}
          <div className="px-4 py-4 border-b border-line shrink-0">
            <div className="relative mb-2">
              <HugeiconsIcon icon={Search01Icon} size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar correos"
                value={emailSearch}
                onChange={(e) => setEmailSearch(e.target.value)}
                placeholder="Buscar por remitente o asunto"
                className="min-h-11 w-full rounded-control border border-line bg-surface-elevated pl-9 pr-3 text-sm text-text-primary placeholder:text-text-secondary focus:border-focus focus:outline-none lg:min-h-9"
              />
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              {selectedCompany ? `${selectedCompany.name} · ` : ""}{emailQuery ? `${visibleEmails.length} de ${emails.length}` : emails.length} correos
              {isSyncing ? " · Sincronizando…" : lastSyncLabel ? ` · Sync ${lastSyncLabel}` : ""}
            </p>
          </div>

          {/* Email list */}
          <div className="crm-mobile-bottom-clearance flex-1 overflow-y-auto">
            {isLoadingEmails ? (
              <div className="flex items-center justify-center py-16">
                <div className="w-6 h-6 border-2 border-line border-t-action-primary rounded-full animate-spin" />
              </div>
            ) : emails.length === 0 ? (
              (() => {
                // Determine WHY the inbox is empty to show the right message
                const noImapCompanies = companies.filter((c) => !c.imapHost);
                const allLackImap = companies.length > 0 && companies.every((c) => !c.imapHost);
                const selectedLacksImap =
                  selectedCompanyId && companies.find((c) => c.id === selectedCompanyId) && !companies.find((c) => c.id === selectedCompanyId)?.imapHost;

                if (folder === "inbox" && (allLackImap || selectedLacksImap)) {
                  const targetCompany = selectedCompanyId
                    ? companies.find((c) => c.id === selectedCompanyId)
                    : null;
                  return (
                    <div className="flex flex-col items-center justify-center py-10 px-4 text-center gap-3">
                      <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center">
                        <HugeiconsIcon icon={InboxIcon} size={22} color="#fbbf24" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-text-primary">IMAP no configurado</p>
                        <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                          Para recibir correos necesitas configurar el servidor IMAP de{" "}
                          {targetCompany ? <strong>{targetCompany.name}</strong> : "la empresa"}.
                          <br />
                          El SMTP solo sirve para <em>enviar</em>.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => {
                          const company = targetCompany || companies.find((c) => !c.imapHost);
                          if (company) openConfig(company);
                        }}
                      >
                        <HugeiconsIcon icon={Settings01Icon} size={13} />
                        Configurar IMAP
                      </Button>
                      {!targetCompany && noImapCompanies.length > 1 && (
                        <p className="text-xs text-text-secondary">
                          {noImapCompanies.length} empresas sin IMAP configurado
                        </p>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="flex flex-col items-center justify-center py-16 text-text-secondary gap-2 px-4 text-center">
                    <HugeiconsIcon icon={Mail01Icon} size={32} className="opacity-30" />
                    <p className="text-sm">No hay correos en esta carpeta</p>
                    {folder === "inbox" && (
                      <button
                        onClick={() => handleSync(true)}
                        disabled={isSyncing}
                        className="text-xs text-blue-500 hover:text-blue-700 flex items-center gap-1 mt-1"
                      >
                        <HugeiconsIcon icon={Refresh01Icon} size={11} className={isSyncing ? "animate-spin" : ""} />
                        Sincronizar ahora
                      </button>
                    )}
                  </div>
                );
              })()
            ) : (
              visibleEmails.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-text-secondary">Ningún correo coincide con «{emailSearch.trim()}».</p>
              ) :
              visibleEmails.map((email) => (
                <div
                  key={email.id}
                  className={`group flex items-stretch border-b border-line hover:bg-surface-sidebar transition-colors ${
                    selectedEmail?.id === email.id ? "bg-blue-50 border-l-2 border-l-blue-500" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openEmail(email)}
                    className="min-w-0 flex-1 text-left px-4 py-3"
                  >
                    <div className="flex items-start gap-2">
                      {!email.isRead && email.type === "RECEIVED" && (
                        <span className="w-2 h-2 bg-blue-500 rounded-full mt-1.5 shrink-0" />
                      )}
                      <div className={`flex-1 min-w-0 ${email.isRead || email.type === "SENT" ? "pl-4" : ""}`}>
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span
                            className={`text-sm truncate ${
                              !email.isRead && email.type === "RECEIVED"
                                ? "font-semibold text-text-primary"
                                : "font-medium text-text-primary"
                            }`}
                          >
                            {email.type === "DRAFT"
                              ? `Borrador · ${email.toAddress ? sanitizeEmail(email.toAddress) : "sin destinatario"}`
                              : email.type === "SENT"
                              ? `→ ${sanitizeEmail(email.toAddress)}`
                              : email.fromName || sanitizeEmail(email.fromAddress)}
                          </span>
                          <span className="text-xs text-text-secondary shrink-0">
                            {new Date(email.receivedAt).toLocaleDateString("es-MX", {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary truncate">{email.subject}</p>
                        <p className="text-xs text-text-secondary truncate mt-0.5">
                          {email.company.name}
                        </p>
                      </div>
                    </div>
                  </button>
                  <div className="mr-1 shrink-0 self-center lg:mr-2 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 [&:has([aria-expanded=true])]:opacity-100">
                    <ActionMenu
                      portal
                      label={`Más acciones: ${email.subject || "correo sin asunto"}`}
                      items={[
                        ...(email.isArchived ? [] : [{ key: "archive", label: "Archivar", icon: Archive01Icon, onSelect: () => void handleArchive(email.id) }]),
                        { key: "delete", label: "Eliminar correo", icon: Delete01Icon, tone: "danger" as const, onSelect: () => void handleDelete(email.id) },
                      ]}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Email detail */}
        <div
          className={`min-w-0 flex-1 flex-col overflow-hidden bg-surface-app ${
            selectedEmail || isLoadingDetail ? "flex" : "hidden lg:flex"
          }`}
        >
          {isLoadingDetail ? (
            <div className="flex flex-1 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-3 border-line border-t-action-primary" />
            </div>
          ) : selectedEmail ? (
            <>
              {/* Email detail header */}
              <div className="relative shrink-0 border-b border-line bg-surface-elevated px-1 py-0 sm:px-6 lg:py-4">
                <div className="flex min-h-10 items-center gap-0.5 lg:items-start lg:justify-between lg:gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-1 lg:items-start lg:gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedEmail(null)}
                      className="flex size-9 min-h-0! min-w-0! shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary lg:hidden"
                      title="Volver a la lista"
                      aria-label="Volver a la lista"
                    >
                      <HugeiconsIcon icon={ArrowLeft01Icon} size={18} />
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col justify-center text-center lg:text-left">
                    <h2 className="m-0 line-clamp-1 text-sm font-semibold leading-tight text-text-primary lg:mb-2 lg:line-clamp-none lg:text-lg lg:font-bold">
                      {selectedEmail.subject}
                    </h2>
                    <details className="group lg:hidden">
                      <summary className="flex min-h-0! min-w-0! cursor-pointer list-none items-center justify-center gap-1 truncate text-xs leading-tight text-text-secondary [&::-webkit-details-marker]:hidden">
                        <span className="truncate">
                          {selectedEmail.fromName || sanitizeEmail(selectedEmail.fromAddress)}
                          {" · "}
                          {new Date(selectedEmail.receivedAt).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span aria-hidden="true" className="shrink-0 text-xs transition-transform group-open:rotate-180">▾</span>
                      </summary>
                      <div className="mt-1 space-y-0.5 pb-1 text-xs text-text-secondary">
                        <p className="truncate">
                          De:{" "}
                          {selectedEmail.fromName
                            ? `${selectedEmail.fromName} <${sanitizeEmail(selectedEmail.fromAddress)}>`
                            : sanitizeEmail(selectedEmail.fromAddress)}
                        </p>
                        <p className="truncate">Para: {sanitizeEmail(selectedEmail.toAddress)}</p>
                        {selectedEmail.ccAddress && <p className="truncate">CC: {selectedEmail.ccAddress}</p>}
                        <p className="truncate">{selectedEmail.company.name}</p>
                      </div>
                    </details>
                    <div className="hidden flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary lg:flex">
                      <span>
                        <span className="text-text-secondary text-xs">De:</span>{" "}
                        {selectedEmail.fromName
                          ? `${selectedEmail.fromName} <${sanitizeEmail(selectedEmail.fromAddress)}>`
                          : sanitizeEmail(selectedEmail.fromAddress)}
                      </span>
                      <span>
                        <span className="text-text-secondary text-xs">Para:</span>{" "}
                        {sanitizeEmail(selectedEmail.toAddress)}
                      </span>
                      {selectedEmail.ccAddress && (
                        <span>
                          <span className="text-text-secondary text-xs">CC:</span>{" "}
                          {selectedEmail.ccAddress}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 hidden text-xs text-text-secondary lg:block">
                      {new Date(selectedEmail.receivedAt).toLocaleString("es-MX", {
                        weekday: "short",
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · {selectedEmail.company.name}
                    </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 lg:shrink-0">
                    {selectedEmail.type === "DRAFT" && (
                      <button
                        onClick={() => openDraft(selectedEmail)}
                        className="flex min-h-11 items-center gap-1.5 rounded-control bg-surface-sidebar px-3 text-sm font-medium text-text-primary transition-colors hover:bg-nav-active lg:min-h-8"
                      >
                        <HugeiconsIcon icon={PencilEdit01Icon} size={13} />
                        Editar y enviar
                      </button>
                    )}
                    {selectedEmail.type === "RECEIVED" && (
                      <button
                        onClick={() => openReply(selectedEmail)}
                        className="hidden min-h-11 items-center gap-1.5 rounded-control bg-surface-sidebar px-3 text-sm font-medium text-text-primary transition-colors hover:bg-nav-active sm:flex lg:min-h-8"
                      >
                        <HugeiconsIcon icon={MailReplyIcon} size={13} />
                        Responder
                      </button>
                    )}
                    {selectedEmail.type === "RECEIVED" && (
                      <button
                        onClick={() => openReply(selectedEmail)}
                        aria-label="Responder"
                        className="flex size-9 min-h-0! min-w-0! items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary sm:hidden"
                        title="Responder"
                      >
                        <HugeiconsIcon icon={MailReplyIcon} size={15} />
                      </button>
                    )}
                    <button
                      onClick={() => handleToggleRead(selectedEmail)}
                      className="hidden size-11 shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary lg:flex lg:size-8"
                      title={selectedEmail.isRead ? "Marcar como no leído" : "Marcar como leído"}
                    >
                      {selectedEmail.isRead ? <HugeiconsIcon icon={ViewOffIcon} size={15} /> : <HugeiconsIcon icon={ViewIcon} size={15} />}
                    </button>
                    {selectedEmail.type === "RECEIVED" && !selectedEmail.isSpam && (
                      <button
                        onClick={() => handleToggleSpam(selectedEmail.id, true)}
                        className="hidden size-11 shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary lg:flex lg:size-8"
                        title="Marcar como spam"
                      >
                        <HugeiconsIcon icon={SpamIcon} size={15} />
                      </button>
                    )}
                    {selectedEmail.isSpam ? (
                      <button
                        onClick={() => handleToggleSpam(selectedEmail.id, false)}
                        className="hidden size-11 shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary lg:flex lg:size-8"
                        title="No es spam"
                      >
                        <HugeiconsIcon icon={CheckmarkCircle02Icon} size={15} />
                      </button>
                    ) : (
                      !selectedEmail.isArchived && (
                        <button
                          onClick={() => handleArchive(selectedEmail.id)}
                          className="hidden size-11 shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary lg:flex lg:size-8"
                          title="Archivar"
                        >
                          <HugeiconsIcon icon={ArchiveIcon} size={15} />
                        </button>
                      )
                    )}
                    <button
                      onClick={() => handleDelete(selectedEmail.id)}
                      className="hidden size-11 shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-danger-soft hover:text-danger lg:flex lg:size-8"
                      title="Eliminar"
                    >
                      <HugeiconsIcon icon={Delete01Icon} size={15} />
                    </button>
                    {/* Móvil: el resto de acciones va en un menú «⋯» para que la cabecera quede en una sola fila. */}
                    <div className="relative lg:hidden">
                      <button
                        type="button"
                        onClick={() => setMailMenu((value) => !value)}
                        aria-haspopup="menu"
                        aria-expanded={mailMenu}
                        aria-label="Más acciones"
                        className="flex size-9 min-h-0! min-w-0! items-center justify-center rounded-full text-text-secondary hover:bg-nav-hover hover:text-text-primary"
                      >
                        <HugeiconsIcon icon={MoreHorizontalIcon} size={18} />
                      </button>
                      {mailMenu && (
                        <>
                          <button type="button" aria-label="Cerrar menú" tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setMailMenu(false)} />
                          <div role="menu" className="crm-floating-menu absolute right-0 top-full z-40 mt-1 w-56 overflow-hidden rounded-surface border border-line bg-surface-elevated py-1">
                            {[
                              { label: selectedEmail.isRead ? "Marcar como no leído" : "Marcar como leído", run: () => handleToggleRead(selectedEmail), show: true },
                              { label: "Marcar como spam", run: () => handleToggleSpam(selectedEmail.id, true), show: selectedEmail.type === "RECEIVED" && !selectedEmail.isSpam },
                              { label: "No es spam", run: () => handleToggleSpam(selectedEmail.id, false), show: selectedEmail.isSpam },
                              { label: "Archivar", run: () => handleArchive(selectedEmail.id), show: !selectedEmail.isSpam && !selectedEmail.isArchived },
                              { label: "Eliminar", run: () => handleDelete(selectedEmail.id), show: true, danger: true },
                            ]
                              .filter((item) => item.show)
                              .map((item) => (
                                <button
                                  key={item.label}
                                  type="button"
                                  role="menuitem"
                                  onClick={() => { setMailMenu(false); item.run(); }}
                                  className={`flex min-h-11 w-full items-center px-4 text-left text-sm hover:bg-nav-hover ${item.danger ? "text-danger" : "text-text-primary"}`}
                                >
                                  {item.label}
                                </button>
                              ))}
                          </div>
                        </>
                      )}
                    </div>
                    <button
                      onClick={() => setSelectedEmail(null)}
                      className="hidden size-8 items-center justify-center rounded-lg p-1.5 text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary lg:flex"
                      title="Cerrar"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={15} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Email body */}
              <div className="crm-mobile-bottom-clearance flex flex-1 flex-col overflow-y-auto p-6">
                {selectedEmail.attachments.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    {selectedEmail.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={`/api/emails/${selectedEmail.id}/attachments/${att.id}`}
                        download={att.filename}
                        className="flex min-h-11 items-center gap-2 px-3 py-2 bg-surface-elevated border border-line rounded-control text-xs text-text-primary hover:bg-surface-sidebar transition-colors lg:min-h-9"
                      >
                        <HugeiconsIcon icon={FileAttachmentIcon} size={14} color="#9ca3af" />
                        <span className="max-w-[200px] truncate">{att.filename}</span>
                        <span className="text-text-secondary">· {formatFileSize(att.size)}</span>
                        <HugeiconsIcon icon={Download01Icon} size={13} color="#9ca3af" />
                      </a>
                    ))}
                  </div>
                )}

                {/* Blanco literal a propósito: el HTML del correo asume fondo blanco. */}
                <div className="flex flex-1 flex-col overflow-clip rounded-lg border border-line bg-[#ffffff]">
                  {selectedEmail.bodyHtml ? (
                    <EmailFrame html={withExternalLinks(selectedEmail.bodyHtml)} title="Email body" />
                  ) : selectedEmail.bodyText ? (
                    <pre className="p-6 text-sm text-text-primary whitespace-pre-wrap font-sans leading-relaxed">
                      {selectedEmail.bodyText}
                    </pre>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-16 text-text-secondary gap-2">
                      <HugeiconsIcon icon={Mail01Icon} size={32} className="opacity-30" />
                      <p className="text-sm">Este correo no tiene contenido</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center flex-1 text-text-secondary gap-3">
              <HugeiconsIcon icon={Mail01Icon} size={48} className="opacity-20" />
              <p className="text-base font-medium text-text-secondary">Selecciona un correo</p>
              <p className="text-sm text-text-secondary">para ver su contenido aquí</p>
            </div>
          )}
        </div>
      </div>

      {/* Compose Modal */}
      {isComposing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-end sm:justify-center bg-brand-obsidian/45 p-4">
          <div
            ref={composeDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-title"
            className="bg-surface-elevated rounded-surface overflow-hidden w-full max-w-xl flex flex-col max-h-[85vh] border border-line"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-line flex items-center justify-between shrink-0">
              <h3 id="compose-title" className="text-sm font-bold text-text-primary flex items-center gap-2">
                <HugeiconsIcon icon={PencilEdit01Icon} size={15} className="text-text-secondary" aria-hidden="true" />
                Nuevo correo
              </h3>
              {/* Right side: AI button + close */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setShowAiDraft((v) => !v); setAiResult(null); }}
                  className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg transition-colors ${
                    showAiDraft
                      ? "bg-surface-sidebar text-action-ink font-medium"
                      : "bg-surface-sidebar text-text-secondary hover:bg-nav-hover hover:text-text-primary"
                  }`}
                >
                  <HugeiconsIcon icon={SparklesIcon} size={13} className={showAiDraft ? "text-action-ink" : undefined} />
                  Redactar con IA
                </button>
                <button
                  onClick={() => void requestCloseCompose()}
                  type="button"
                  aria-label="Cerrar"
                  className="inline-flex items-center justify-center bg-surface-sidebar text-text-secondary hover:text-text-primary p-1 rounded-lg hover:bg-nav-hover transition-colors"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </button>
              </div>
            </div>

            <form onSubmit={handleSend} className="flex-1 overflow-y-auto flex flex-col">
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
                  <textarea
                    rows={2}
                    placeholder="Describe lo que quieres comunicar... (ej: seguimiento a propuesta enviada la semana pasada)"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="w-full text-sm border border-line rounded-lg px-3 py-2 bg-surface-elevated focus:outline-none focus:border-focus resize-none text-text-primary placeholder:text-text-secondary"
                  />
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-1">
                      {(["formal", "casual", "friendly"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setAiTone(t)}
                          className={`text-xs px-2.5 py-1 rounded-md transition-colors capitalize ${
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
                      disabled={!aiPrompt.trim()}
                      loading={aiLoading}
                    >
                      {!aiLoading && <HugeiconsIcon icon={SparklesIcon} size={12} />}
                      {aiLoading ? "Generando..." : "Generar"}
                    </Button>
                  </div>
                  {/* Result */}
                  {aiResult && (
                    <div className="mt-3 border border-line rounded-lg bg-surface-elevated overflow-hidden">
                      <div className="px-3 py-2 border-b border-line">
                        <p className="text-xs text-text-secondary">Asunto: <span className="text-text-primary font-medium">{aiResult.subject}</span></p>
                      </div>
                      <div className="px-3 py-2 max-h-28 overflow-y-auto">
                        <p className="text-xs text-text-secondary whitespace-pre-wrap">{aiResult.body.replace(/<[^>]*>/g, "")}</p>
                      </div>
                      <div className="px-3 py-2 border-t border-line flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setComposeData((p) => ({ ...p, subject: aiResult.subject, bodyHtml: aiResult.body }));
                            setShowAiDraft(false);
                            setAiResult(null);
                            setAiPrompt("");
                          }}
                        >
                          Insertar
                        </Button>
                        <button
                          type="button"
                          onClick={handleAiDraft}
                          disabled={aiLoading}
                          className="text-xs bg-surface-sidebar text-text-secondary hover:text-text-primary px-3 py-1.5 rounded-md hover:bg-nav-hover transition-colors"
                        >
                          Regenerar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              <div className="flex flex-col divide-y divide-line px-5">
                {/* Company selector */}
                <div className="py-3 flex items-center gap-3">
                  <label htmlFor="compose-account" className="text-xs text-text-secondary w-16 shrink-0">Cuenta</label>
                  <select
                    id="compose-account"
                    required
                    value={composeData.companyId || selectedCompanyId || ""}
                    onChange={(e) => setComposeData((p) => ({ ...p, companyId: e.target.value }))}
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
                <div className="py-3 flex items-center gap-3 relative">
                  <label htmlFor="compose-to" className="text-xs text-text-secondary w-16 shrink-0">Para</label>
                  <div className="flex-1 relative">
                    <input
                      id="compose-to"
                      ref={contactInputRef}
                      type="email"
                      required
                      placeholder="destinatario@email.com"
                      value={composeData.to}
                      onChange={(e) => {
                        const val = e.target.value;
                        setComposeData((p) => ({ ...p, to: val }));
                        setShowContactDropdown(val.length >= 1);
                      }}
                      onFocus={() => {
                        if (composeData.to.length >= 1) setShowContactDropdown(true);
                      }}
                      className="w-full text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary"
                    />
                    {showContactDropdown && (() => {
                      const q = composeData.to.toLowerCase();
                      const matches = contacts.filter(
                        (c) =>
                          c.email!.toLowerCase().includes(q) ||
                          c.firstName.toLowerCase().includes(q) ||
                          (c.lastName?.toLowerCase() || "").includes(q)
                      ).slice(0, 8);
                      return matches.length > 0 ? (
                        <div
                          ref={contactDropdownRef}
                          className="crm-floating-menu absolute top-full left-0 right-0 z-50 mt-1 bg-surface-elevated border border-line rounded-lg overflow-hidden"
                        >
                          {matches.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setComposeData((p) => ({ ...p, to: c.email! }));
                                setShowContactDropdown(false);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-surface-sidebar transition-colors"
                            >
                              <span className="text-sm font-medium text-text-primary truncate">
                                {c.firstName} {c.lastName || ""}
                              </span>
                              <span className="text-xs text-text-secondary truncate ml-2 shrink-0">{c.email}</span>
                            </button>
                          ))}
                        </div>
                      ) : null;
                    })()}
                  </div>
                </div>
                {/* CC */}
                <div className="py-3 flex items-center gap-3">
                  <label htmlFor="compose-cc" className="text-xs text-text-secondary w-16 shrink-0">CC</label>
                  <input
                    id="compose-cc"
                    type="text"
                    placeholder="copia@email.com"
                    value={composeData.cc}
                    onChange={(e) => setComposeData((p) => ({ ...p, cc: e.target.value }))}
                    className="flex-1 text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary"
                  />
                </div>
                {/* Subject */}
                <div className="py-3 flex items-center gap-3">
                  <label htmlFor="compose-subject" className="text-xs text-text-secondary w-16 shrink-0">Asunto</label>
                  <input
                    id="compose-subject"
                    type="text"
                    required
                    placeholder="Asunto del correo"
                    value={composeData.subject}
                    onChange={(e) => setComposeData((p) => ({ ...p, subject: e.target.value }))}
                    className="flex-1 text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary"
                  />
                </div>
              </div>

              {/* Body with write/preview toggle */}
              <div className="flex-1 px-5 pt-3 pb-2 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="compose-body" className="text-xs text-text-secondary">Mensaje</label>
                  <div className="flex items-center gap-0.5 bg-surface-sidebar p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPreviewCompose(false)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        !previewCompose ? "bg-surface-elevated text-text-primary" : "bg-nav-hover text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <HugeiconsIcon icon={SourceCodeIcon} size={12} />
                      Escribir
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewCompose(true)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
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
                    required
                    placeholder="Escribe tu mensaje aquí…"
                    rows={8}
                    value={composeData.bodyHtml}
                    onChange={(e) => setComposeData((p) => ({ ...p, bodyHtml: e.target.value }))}
                    className="w-full text-sm bg-transparent focus:outline-none text-text-primary placeholder:text-text-secondary resize-none"
                  />
                ) : (
                  <div className="w-full rounded-lg border border-line overflow-hidden bg-surface-elevated" style={{ minHeight: "200px" }}>
                    {composeData.bodyHtml.trim() ? (
                      <iframe
                        srcDoc={withExternalLinks(composeData.bodyHtml)}
                        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                        className="w-full border-0"
                        style={{ minHeight: "200px", height: "200px" }}
                        title="Previsualización del correo"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full py-10 text-text-secondary gap-2" style={{ minHeight: "200px" }}>
                        <HugeiconsIcon icon={ViewIcon} size={24} className="opacity-40" />
                        <span className="text-xs">Escribe HTML en el editor para previsualizar</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Attachments */}
              {attachments.length > 0 && (
                <div className="px-5 pb-3 flex flex-wrap gap-2">
                  {attachments.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      className="flex items-center gap-2 px-3 py-1.5 bg-surface-sidebar border border-line rounded-lg text-xs text-text-primary"
                    >
                      <HugeiconsIcon icon={FileAttachmentIcon} size={13} className="text-text-secondary" aria-hidden="true" />
                      <span className="max-w-[180px] truncate">{file.name}</span>
                      <span className="text-text-secondary">{formatFileSize(file.size)}</span>
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-text-secondary hover:text-red-600 transition-colors"
                        title="Quitar adjunto"
                        aria-label={`Quitar ${file.name}`}
                      >
                        <HugeiconsIcon icon={Cancel01Icon} size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="sticky bottom-0 z-10 px-3 sm:px-5 py-3 border-t border-line flex flex-wrap justify-between items-center gap-2 shrink-0 bg-[color-mix(in_srgb,var(--color-surface-sidebar)_50%,var(--color-surface-elevated))]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void requestCloseCompose()}
                    className="min-h-11 lg:min-h-10 rounded-control bg-surface-elevated px-3 py-2 text-sm text-text-secondary hover:bg-nav-hover hover:text-text-primary transition-colors"
                  >
                    Cancelar
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFilesSelected}
                  />
                  <button
                    type="button"
                    title="Adjuntar archivos (máx. 10 MB c/u, 20 MB total)"
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex min-h-11 min-w-11 lg:min-h-10 items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm transition-colors border ${
                      attachments.length > 0
                        ? "border-line bg-nav-active text-[var(--nav-active-ink)]"
                        : "border-line bg-surface-elevated text-text-secondary hover:bg-nav-hover hover:text-text-primary"
                    }`}
                  >
                    <HugeiconsIcon icon={FileAttachmentIcon} size={14} />
                    <span className="max-sm:sr-only">Adjuntar</span>
                  </button>
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  {/* Schedule */}
                  <div className="flex items-center gap-1">
                    {showSchedulePicker && (
                      <input
                        type="datetime-local"
                        value={composeData.scheduledAt}
                        min={new Date(Date.now() + 60000).toISOString().slice(0, 16)}
                        onChange={(e) => setComposeData((p) => ({ ...p, scheduledAt: e.target.value }))}
                        className="min-h-11 lg:min-h-10 text-xs border border-line rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-focus/40"
                      />
                    )}
                    <button
                      type="button"
                      title="Programar envío"
                      onClick={() => {
                        setShowSchedulePicker((v) => !v);
                        if (showSchedulePicker) setComposeData((p) => ({ ...p, scheduledAt: "" }));
                      }}
                      className={`flex min-h-11 min-w-11 lg:min-h-10 items-center justify-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors border ${
                        composeData.scheduledAt
                          ? "border-line bg-nav-active text-[var(--nav-active-ink)]"
                          : "border-line bg-surface-elevated text-text-secondary hover:bg-nav-hover"
                      }`}
                    >
                      <HugeiconsIcon icon={Clock01Icon} size={14} />
                      <span className="max-sm:sr-only">{composeData.scheduledAt ? "Programado" : "Programar"}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveDraft()}
                    disabled={isSending || isSavingDraft}
                    title="Guardar borrador"
                    className="flex min-h-11 min-w-11 lg:min-h-10 items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors border border-line bg-surface-elevated text-text-secondary hover:bg-nav-hover disabled:opacity-50"
                  >
                    <HugeiconsIcon icon={PencilEdit01Icon} size={14} />
                    <span className="max-sm:sr-only">{isSavingDraft ? "Guardando..." : "Guardar borrador"}</span>
                  </button>
                  <Button
                    type="submit"
                    disabled={isSending}
                  >
                    <HugeiconsIcon icon={SentIcon} size={14} />
                    {isSending
                      ? composeData.scheduledAt ? "Programando…" : "Enviando…"
                      : composeData.scheduledAt ? "Programar" : "Enviar"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IMAP/SMTP Config Modal */}
      {showImapModal && configCompanyId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-obsidian/35 p-4">
          <div className="bg-surface-elevated rounded-lg w-full max-w-lg flex flex-col max-h-[90vh]">
            <div className="px-6 py-5 border-b border-line flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  Configurar cuenta de correo
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  {companies.find((c) => c.id === configCompanyId)?.name}
                </p>
              </div>
              <button
                onClick={() => setShowImapModal(false)}
                className="text-text-secondary hover:text-text-secondary p-1"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
              {/* SMTP Section */}
              <div>
                <h4 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
                  <HugeiconsIcon icon={SentIcon} size={14} color="#3b82f6" />
                  Configuración de envío (SMTP)
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Servidor SMTP</label>
                    <input
                      type="text"
                      placeholder="smtp.gmail.com"
                      value={imapForm.smtpHost}
                      onChange={(e) => setImapForm((p) => ({ ...p, smtpHost: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Puerto</label>
                    <input
                      type="number"
                      placeholder="465"
                      value={imapForm.smtpPort}
                      onChange={(e) => setImapForm((p) => ({ ...p, smtpPort: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Usuario</label>
                    <input
                      type="text"
                      placeholder="tu@email.com"
                      value={imapForm.smtpUser}
                      onChange={(e) => setImapForm((p) => ({ ...p, smtpUser: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Contraseña</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={imapForm.smtpPass}
                      onChange={(e) => setImapForm((p) => ({ ...p, smtpPass: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1 col-span-2">
                    <label className="text-xs text-text-secondary">Email remitente (From)</label>
                    <input
                      type="email"
                      placeholder="noreply@tuempresa.com"
                      value={imapForm.smtpFromEmail}
                      onChange={(e) => setImapForm((p) => ({ ...p, smtpFromEmail: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex items-center gap-2 col-span-2">
                    <input
                      type="checkbox"
                      id="smtpSecure"
                      checked={imapForm.smtpSecure}
                      onChange={(e) => setImapForm((p) => ({ ...p, smtpSecure: e.target.checked }))}
                      className="w-4 h-4 rounded"
                    />
                    <label htmlFor="smtpSecure" className="text-xs text-text-secondary">
                      Usar conexión segura (SSL/TLS)
                    </label>
                  </div>
                </div>
              </div>

              {/* IMAP Section */}
              <div>
                <h4 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
                  <HugeiconsIcon icon={InboxIcon} size={14} color="#22c55e" />
                  Configuración de recepción (IMAP)
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Servidor IMAP</label>
                    <input
                      type="text"
                      placeholder="imap.gmail.com"
                      value={imapForm.imapHost}
                      onChange={(e) => setImapForm((p) => ({ ...p, imapHost: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Puerto</label>
                    <input
                      type="number"
                      placeholder="993"
                      value={imapForm.imapPort}
                      onChange={(e) => setImapForm((p) => ({ ...p, imapPort: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Usuario</label>
                    <input
                      type="text"
                      placeholder="tu@email.com"
                      value={imapForm.imapUser}
                      onChange={(e) => setImapForm((p) => ({ ...p, imapUser: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary">Contraseña</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={imapForm.imapPass}
                      onChange={(e) => setImapForm((p) => ({ ...p, imapPass: e.target.value }))}
                      className="px-3 py-2 rounded-lg border border-line text-sm focus:outline-none focus:ring-1 focus:ring-focus/40"
                    />
                  </div>
                  <div className="flex items-center gap-2 col-span-2">
                    <input
                      type="checkbox"
                      id="imapSecure"
                      checked={imapForm.imapSecure}
                      onChange={(e) => setImapForm((p) => ({ ...p, imapSecure: e.target.checked }))}
                      className="w-4 h-4 rounded"
                    />
                    <label htmlFor="imapSecure" className="text-xs text-text-secondary">
                      Usar conexión segura (SSL/TLS)
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap justify-between gap-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => void handleRemoveMailAccount()}
                  disabled={isSavingConfig || isRemovingAccount}
                  className="px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                >
                  {isRemovingAccount ? "Quitando…" : "Quitar cuenta y borrar correos"}
                </button>
                <div className="flex gap-3 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowImapModal(false)}
                    className="px-4 py-2 text-sm text-text-secondary hover:text-text-primary rounded-lg hover:bg-nav-hover transition-colors"
                  >
                    Cancelar
                  </button>
                  <Button
                    type="submit"
                    disabled={isSavingConfig || isRemovingAccount}
                  >
                    {isSavingConfig ? "Guardando..." : "Guardar configuración"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
