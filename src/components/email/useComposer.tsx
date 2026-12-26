"use client";

import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Cancel01Icon, Clock01Icon, FileAttachmentIcon, PencilEdit01Icon, SentIcon, SparklesIcon, ViewIcon } from "@hugeicons/core-free-icons";
import ModelSelector from "@/app/assistant/[id]/_components/ModelSelector";
import { mailDocument } from "@/src/components/email/EmailReader";
import { formatFileSize, formatWhen, type EmailDetail, type MailCompany } from "@/src/components/email/types";
import { ActionMenu, Button, useDialog } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import type { EmailFolder } from "@/src/context/EmailContext";
import { useToast } from "@/src/context/ToastContext";
import { useStoredAiModel } from "@/src/hooks/useStoredAiModel";
import { composeHtml, htmlToPlain, localInputToIso, parseRecipients, toLocalInput } from "@/src/lib/email-compose";
import { createDraftSaver, type DraftRequests, type DraftSaver, type DraftSnapshot, type DraftStatus } from "@/src/lib/draft-saver";

type ComposeKind = "new" | "reply" | "followup" | "forward" | "draft";
const COMPOSE_TITLE: Record<ComposeKind, string> = { new: "Nuevo correo", reply: "Responder", followup: "Escribir seguimiento", forward: "Reenviar", draft: "Editar borrador" };
type ComposeFields = { to: string; cc: string; subject: string; bodyHtml: string; companyId: string; scheduledAt: string };
const EMPTY_COMPOSE: ComposeFields = { to: "", cc: "", subject: "", bodyHtml: "", companyId: "", scheduledAt: "" };

/** Responder o dar seguimiento: se escribe debajo del correo, con destinatario y asunto ya puestos. */
const isAnswer = (kind: ComposeKind) => kind === "reply" || kind === "followup";
/** Fila de un campo. Al escribir basta el cursor; el desplegable no tiene, y con el teclado se marca con un fondo suave. */
const FIELD_ROW = "-mx-5 flex items-center gap-3 px-5 py-3 has-[select:focus-visible]:bg-nav-hover";

const FOOT_BUTTON = "flex min-h-11 items-center justify-center gap-1.5 rounded-control border border-line bg-surface-elevated px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary max-sm:hidden lg:min-h-10";

const snapshotOf = (fields: ComposeFields, quoteHtml: string, files: File[]): DraftSnapshot => ({
  to: fields.to,
  cc: fields.cc,
  subject: fields.subject,
  bodyHtml: composeHtml(fields.bodyHtml, quoteHtml),
  companyId: fields.companyId,
  files,
});

/** Atrás, y espera a que termine: quien navegue después no se cruza con esta vuelta. */
export const goBack = () =>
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

export const mailUrl = (folder: EmailFolder, emailId?: string) => `/emails?box=${folder}${emailId ? `&correo=${encodeURIComponent(emailId)}` : ""}`;

type ComposerOptions = {
  companies: MailCompany[];
  /** Cuenta elegida en la pantalla: se envía desde ella si puede enviar. */
  selectedCompanyId: string | null;
  /** Correo abierto detrás del redactor; `readable` cuando ya se puede responder dentro de él. */
  openId: string | null;
  readable: boolean;
  /** Un borrador cambió o se quitó. */
  onDraftChanged: (id: string | null) => void;
  /** Se cerró «Editar borrador». */
  onDraftClosed: () => Promise<void>;
  onSent: (draftId: string | null) => Promise<void>;
  /** «Abrir» del aviso «Guardado en Borradores». */
  onOpenDraft: (id: string) => void;
  /** El redactor ya no está en pantalla. */
  onLeft?: () => void;
};

/**
 * Redactor de correo: lo usan Correo y la ventana que abre el buscador. Guarda solo en Borradores y únicamente envía con su botón.
 * `modal` es la ventana; `content`, lo mismo sin ella, para responder dentro del correo abierto.
 */
export function useComposer({ companies, selectedCompanyId, openId, readable, onDraftChanged, onDraftClosed, onSent, onOpenDraft, onLeft }: ComposerOptions) {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { modelId: aiModelId, setModelId: setAiModelId } = useStoredAiModel();
  /** Guarda y cierra. Falso: la persona prefirió seguir escribiendo. */
  const finishRef = useRef<() => Promise<boolean>>(async () => true);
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
    if (composeEntry.current) {
      composeEntry.current = false;
      await goBack();
    }
    onLeft?.();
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
    onDraftChanged(id);
    if (composeKind === "draft") await onDraftClosed();
    if (result === "saved" && id) {
      addToast(composeData.scheduledAt ? "Guardado en Borradores, sin la hora programada." : "Guardado en Borradores.", "success", {
        label: "Abrir",
        onClick: () => onOpenDraft(id),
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
    onDraftChanged(saver.draftId);
    if (editing) await onDraftClosed();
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
  const inline = isComposing && composeInline && openId === replyToId && readable;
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
      await leaveCompose();
      await onSent(draftId);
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
  const content = isComposing && (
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

  const modal = isComposing && !inline && !(closing && composeInline) && (
        <div data-mail data-mail-composer className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-obsidian/45 p-2 sm:items-center sm:p-4">
          <div
            ref={composeDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-title"
            className="bg-surface-elevated rounded-surface overflow-hidden w-full max-w-2xl flex flex-col max-h-[85vh] border border-line"
          >
            {content}
          </div>
        </div>
      );

  return { isComposing, inline: inline && !closing, scheduling: showSchedulePicker, start: startCompose, finish: finishCompose, content, modal };
}
