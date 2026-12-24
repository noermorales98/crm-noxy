import type { EmailFolder } from "@/src/context/EmailContext";

export type MailCompany = {
  id: string;
  name: string;
  smtpHost: string | null;
  imapHost: string | null;
  smtpUser?: string | null;
  smtpFromEmail?: string | null;
  imapUser?: string | null;
};

type EmailBase = {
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
  scheduledAt: string | null;
  companyId: string;
  company: { id: string; name: string };
};

export type EmailSummary = EmailBase & {
  /** Enviados y borradores: a quién va, con el nombre del contacto si se conoce. */
  toLabel: string | null;
  snippet: string;
  attachmentCount: number;
  /** Programado y todavía sin salir. */
  isPending: boolean;
};

export type EmailAttachmentInfo = { id: string; filename: string; contentType: string; size: number };

export type EmailDetail = EmailBase & {
  bodyHtml: string | null;
  bodyText: string | null;
  ccAddress: string | null;
  messageId: string | null;
  attachments: EmailAttachmentInfo[];
};

export const FOLDER_LABEL: Record<EmailFolder, string> = {
  inbox: "Entrada",
  sent: "Enviados",
  drafts: "Borradores",
  archived: "Archivados",
  spam: "Spam",
};

export const folderOf = (email: Pick<EmailBase, "type" | "isArchived" | "isSpam">): EmailFolder =>
  email.type === "DRAFT" ? "drafts" : email.isSpam ? "spam" : email.isArchived ? "archived" : email.type === "SENT" ? "sent" : "inbox";

export const isFolder = (value: string | null): value is EmailFolder => value !== null && Object.hasOwn(FOLDER_LABEL, value);

/** Direcciones que no llegaron bien del servidor de correo. */
export function sanitizeEmail(address: string | null | undefined, fallback = "desconocido"): string {
  if (!address || address.includes("undefined") || address.includes("null")) return fallback;
  return address;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Programado y todavía sin salir: el envío real es el que le pone messageId. */
export const isPendingSend = (email: Pick<EmailDetail, "type" | "scheduledAt" | "messageId">) => email.type === "SENT" && email.scheduledAt !== null && email.messageId === null;

/** Programado, sin salir y con la hora ya pasada hace más de una hora: algo falló al enviarlo. */
export const isOverdueSend = (scheduledAt: string | null) => scheduledAt !== null && Date.now() - new Date(scheduledAt).getTime() > 60 * 60_000;

/** Con el año solo si no es el actual, igual que en la lista. */
export function formatWhen(value: string, now = new Date()): string {
  const date = new Date(value);
  return date.toLocaleString("es-MX", {
    weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}
