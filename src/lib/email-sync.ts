import { openMailSecret } from "@/src/lib/mail-secret";
import { prisma } from "@/src/lib/db";
import { createNotification } from "@/src/lib/notifications";
import { newEmailNotificationText } from "@/src/lib/notification-seen";
import { detectSpam } from "@/src/lib/spam-detector";
import { SYNC_LOCK_MS, hasAttachmentPart, hasNewUids, isSyncDue, newUidMessages } from "@/src/lib/email-sync-rules";

// Common Spam/Junk folder leaf names used as a fallback when the server doesn't
// advertise the IMAP SPECIAL-USE "\Junk" flag (RFC 6154). imapflow's `mb.name` is
// the folder's leaf name (e.g. "Spam"), not its full path, so only leaf names
// belong here — a nested path like "INBOX.Spam" still matches via its leaf "Spam".
const SPAM_FOLDER_NAMES = ["spam", "junk", "junk e-mail"];

// Conservative cap well under typical shared-hosting MySQL max_allowed_packet values (often 4-16MB) —
// an attachment over this is skipped (not stored) rather than risking a failed INSERT for the whole email.
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10MB

async function findSpamMailboxPath(client: any): Promise<string | null> {
  const mailboxes = await client.list();
  const bySpecialUse = mailboxes.find((mb: any) => mb.specialUse === "\\Junk");
  if (bySpecialUse) return bySpecialUse.path;

  const byName = mailboxes.find((mb: any) => SPAM_FOLDER_NAMES.includes(String(mb.name).toLowerCase()));
  return byName ? byName.path : null;
}

type HeaderAddress = { address?: string; group?: HeaderAddress[] };
type AddressHeader = { value?: HeaderAddress[] };

/** Direcciones de una cabecera de mailparser (un objeto, o varios si la cabecera se repite), separadas por coma. */
function headerAddresses(header: AddressHeader | AddressHeader[] | null | undefined): string | null {
  const list = (Array.isArray(header) ? header : header ? [header] : [])
    .flatMap((h) => h?.value ?? [])
    .flatMap((v) => (v?.group ? v.group : [v]))
    .map((v) => v?.address)
    .filter(Boolean);
  return list.length > 0 ? list.join(", ") : null;
}

type CompanyRef = { id: string; name: string; organizationId: string; imapUser: string };
type MailboxOptions = { forceSpam: boolean; notifyOnNew: boolean; backfillAttachments: boolean };

/** Descarga solo lo nuevo de un buzón: primero UIDs y sobres; el cuerpo, únicamente de lo que falta guardar. */
async function syncMailbox(
  client: any,
  mailboxPath: string,
  lastUid: number,
  company: CompanyRef,
  simpleParser: any,
  options: MailboxOptions
): Promise<{ fetched: number; newMaxUid: number }> {
  // STATUS no abre el buzón: si no llegó nada, se termina aquí.
  const status = await client.status(mailboxPath, { uidNext: true });
  if (!hasNewUids(status?.uidNext, lastUid)) return { fetched: 0, newMaxUid: lastUid };

  const lock = await client.getMailboxLock(mailboxPath);
  let newMaxUid = lastUid;
  let fetched = 0;

  try {
    const listed = await client.fetchAll(
      `${lastUid + 1}:*`,
      { uid: true, envelope: true, ...(options.backfillAttachments ? { bodyStructure: true } : {}) },
      { uid: true }
    );
    const pending = newUidMessages<any>(listed, lastUid).filter((m) => m.envelope);
    if (pending.length === 0) return { fetched, newMaxUid };

    const messageIds: string[] = pending.map((m) => m.envelope.messageId).filter(Boolean);
    const [deletedRows, existingRows] = await Promise.all([
      prisma.deletedEmail.findMany({ where: { companyId: company.id }, select: { messageId: true } }),
      messageIds.length
        ? prisma.email.findMany({
            where: { companyId: company.id, messageId: { in: messageIds } },
            select: { messageId: true, _count: { select: { attachments: true } } },
          })
        : Promise.resolve([]),
    ]);
    const deletedMessageIds = new Set(deletedRows.map((row) => row.messageId));
    const stored = new Map(existingRows.map((row) => [row.messageId, row._count.attachments]));

    for (const meta of pending) {
      const uid: number = meta.uid;
      newMaxUid = uid;

      const envelopeId: string | undefined = meta.envelope.messageId;
      if (envelopeId && deletedMessageIds.has(envelopeId)) continue;
      if (envelopeId && stored.has(envelopeId)) {
        // Ya está guardado: solo se vuelve a bajar en una resincronización, si le faltan adjuntos que sí existen.
        const needsBackfill = options.backfillAttachments && stored.get(envelopeId) === 0 && hasAttachmentPart(meta.bodyStructure);
        if (!needsBackfill) continue;
      }

      const downloaded = await client.fetchOne(String(uid), { source: true }, { uid: true });
      if (!downloaded) continue; // se borró del servidor entre el listado y la descarga
      const msg = { ...meta, source: downloaded.source };
      const envelope = msg.envelope as any;

      // Parse the full RFC822 source first — mailparser correctly handles
      // encoded headers (From, To, Subject, Date) that the IMAP envelope
      // may return with undefined mailbox/host fields.
      let bodyHtml: string | null = null;
      let bodyText: string | null = null;
      let parsedFrom: { name?: string; address?: string } | null = null;
      let parsedTo: string | null = null;
      let ccAddress: string | null = null;
      let parsedSubject: string | null = null;
      let parsedDate: Date | null = null;
      let parsedMessageId: string | null = null;
      let parsedAttachments: any[] = [];

      if (msg.source) {
        try {
          const parsed = await simpleParser(msg.source);
          bodyHtml = parsed.html || null;
          bodyText = parsed.text || null;
          parsedFrom = parsed.from?.value?.[0] ?? null;
          // Todos los destinatarios y la copia: sin ellos «Responder a todos» dejaría gente fuera.
          parsedTo = headerAddresses(parsed.to);
          ccAddress = headerAddresses(parsed.cc);
          parsedSubject = parsed.subject || null;
          parsedDate = parsed.date ?? null;
          parsedMessageId = parsed.messageId || null;
          // Only real attachments — exclude "inline" cid:-embedded images used by the HTML body itself.
          // Skip anything over MAX_ATTACHMENT_BYTES: this shared-hosting MySQL's max_allowed_packet is
          // commonly well under what mail providers allow per attachment (~25MB), and a single oversized
          // INSERT would otherwise throw and permanently stall this company's sync (see Step 3 below).
          parsedAttachments = (parsed.attachments || [])
            .filter((att: any) => att.contentDisposition === "attachment")
            .map((att: any) => ({
              filename: att.filename || "adjunto",
              contentType: att.contentType || "application/octet-stream",
              size: att.size ?? att.content?.length ?? 0,
              content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content),
            }))
            .filter((att: { filename: string; contentType: string; size: number; content: Buffer }) => {
              if (att.size > MAX_ATTACHMENT_BYTES) {
                console.error(`Skipping oversized attachment "${att.filename}" (${att.size} bytes, over ${MAX_ATTACHMENT_BYTES} cap)`);
                return false;
              }
              return true;
            });
        } catch {
          bodyText = msg.source.toString("utf-8").substring(0, 50000);
        }
      }

      // Prefer mailparser values; fall back to IMAP envelope
      const messageId: string | null =
        parsedMessageId || envelope.messageId || null;
      const subject: string =
        parsedSubject || envelope.subject || "(sin asunto)";
      const receivedAt: Date =
        parsedDate ?? (envelope.date ? new Date(envelope.date) : new Date());

      // From address: mailparser first, then IMAP envelope
      const envFrom = envelope.from?.[0] as any;
      const fromAddress: string =
        parsedFrom?.address ||
        envFrom?.address ||
        (envFrom?.mailbox && envFrom?.host ? `${envFrom.mailbox}@${envFrom.host}` : null) ||
        "desconocido@desconocido";
      const fromName: string | null =
        parsedFrom?.name || envFrom?.name || null;

      // To address: mailparser first, then IMAP envelope
      const envTo = envelope.to?.[0] as any;
      const toAddress: string =
        parsedTo ||
        envTo?.address ||
        (envTo?.mailbox && envTo?.host ? `${envTo.mailbox}@${envTo.host}` : null) ||
        company.imapUser;

      // Dedup by messageId to avoid storing the same email twice (the envelope may not carry it)
      if (messageId && deletedMessageIds.has(messageId)) {
        continue;
      }
      if (messageId) {
        const existing = await prisma.email.findFirst({
          where: { messageId, companyId: company.id },
          select: { id: true, _count: { select: { attachments: true } } },
        });
        if (existing) {
          // Backfill: this email was synced before attachment support existed (or its attachments
          // were previously skipped/oversized) — attach anything real we can see now, without
          // creating a duplicate Email row. A failure here (e.g. combined attachments still over
          // MySQL's max_allowed_packet, even though each is under MAX_ATTACHMENT_BYTES) must not
          // stall the whole sync the way a failed primary create would — just skip this backfill
          // and move on; the email row itself is untouched and lastUid still advances normally.
          if (existing._count.attachments === 0 && parsedAttachments.length > 0) {
            try {
              await prisma.emailAttachment.createMany({
                data: parsedAttachments.map((a) => ({
                  emailId: existing.id,
                  filename: a.filename,
                  contentType: a.contentType,
                  size: a.size,
                  content: a.content,
                })),
              });
            } catch (backfillErr: any) {
              console.error(
                `Failed to backfill attachments for existing email (messageId ${messageId}):`,
                backfillErr?.message || backfillErr
              );
            }
          }
          continue;
        }
      }

      const isSpam = options.forceSpam || detectSpam({ subject, bodyText, fromAddress, fromName });

      const emailData = {
        messageId,
        uid,
        subject,
        fromAddress,
        fromName,
        toAddress,
        ccAddress,
        bodyHtml,
        bodyText,
        type: "RECEIVED" as const,
        isRead: false,
        isSpam,
        companyId: company.id,
        organizationId: company.organizationId,
        receivedAt,
      };

      let created: { id: string };
      try {
        created = await prisma.email.create({
          select: { id: true },
          data: {
            ...emailData,
            attachments: parsedAttachments.length > 0
              ? { create: parsedAttachments.map((a) => ({ filename: a.filename, contentType: a.contentType, size: a.size, content: a.content })) }
              : undefined,
          },
        });
      } catch (createErr: any) {
        if (parsedAttachments.length === 0) throw createErr;
        // The insert failed with attachments attached (most likely MySQL's max_allowed_packet) —
        // retry without them so the email itself still lands and lastUid still advances, instead
        // of permanently stalling this company's sync on the same message every run.
        console.error(
          `Failed to store email with attachments for ${company.name} (uid ${uid}), retrying without attachments:`,
          createErr?.message || createErr
        );
        created = await prisma.email.create({ data: emailData, select: { id: true } });
      }

      // In-app notification for new email (skip for spam — no notification noise)
      if (options.notifyOnNew && !isSpam) {
        createNotification({
          organizationId: company.organizationId,
          type: "NEW_EMAIL",
          ...newEmailNotificationText({ subject, fromName, fromAddress }),
          link: `/emails?correo=${created.id}`,
          entityId: created.id,
        });
      }

      fetched++;
    }
  } finally {
    lock.release();
  }

  return { fetched, newMaxUid };
}

const IMAP_ACCOUNT_WHERE = { imapHost: { not: null }, imapUser: { not: null }, imapPass: { not: null } } as const;

const ACCOUNT_SELECT = {
  id: true,
  name: true,
  organizationId: true,
  imapHost: true,
  imapPort: true,
  imapUser: true,
  imapPass: true,
  imapSecure: true,
  imapLastUid: true,
  imapSpamLastUid: true,
  lastEmailSyncAt: true,
  emailSyncAttemptAt: true,
  emailSyncLockUntil: true,
} as const;

/** Reserva atómica de una cuenta: falla si otra sincronización la tiene o si se intentó hace menos del mínimo. */
async function claimAccount(companyId: string, minIntervalMs: number): Promise<boolean> {
  const now = new Date();
  const free = { OR: [{ emailSyncLockUntil: null }, { emailSyncLockUntil: { lt: now } }] };
  const limit = new Date(now.getTime() - minIntervalMs);
  const due =
    minIntervalMs > 0
      ? [
          { OR: [{ emailSyncAttemptAt: null }, { emailSyncAttemptAt: { lt: limit } }] },
          { OR: [{ lastEmailSyncAt: null }, { lastEmailSyncAt: { lt: limit } }] },
        ]
      : [];
  const claimed = await prisma.company.updateMany({
    where: { id: companyId, AND: [free, ...due] },
    data: { emailSyncAttemptAt: now, emailSyncLockUntil: new Date(now.getTime() + SYNC_LOCK_MS) },
  });
  return claimed.count === 1;
}

export type SyncEmailsOptions = {
  /** Limita a una organización (sincronización desde el navegador). Sin valor: todas (cron). */
  organizationId?: string;
  companyId?: string | null;
  /** Vuelve a revisar todo el historial. */
  reset?: boolean;
  /** Mínimo desde el último intento o éxito de cada cuenta. 0 = sin mínimo (cron). El bloqueo se respeta siempre. */
  minIntervalMs?: number;
};

export type SyncEmailsResult = {
  /** Cuentas con IMAP que entraban en el alcance pedido. */
  accounts: number;
  companiesProcessed: number;
  /** Solo cuando no se procesó ninguna cuenta. */
  skippedReason: "no-imap" | "recent" | "busy" | null;
  newEmailsFetched: number;
  errors: string[];
  lastSyncedAt: Date | null;
};

const latest = (dates: (Date | null)[]) =>
  dates.reduce<Date | null>((max, date) => (date && (!max || date > max) ? date : max), null);

/** Única entrada de sincronización de correo: la usan el cron y las llamadas desde el CRM. */
export async function syncEmails(options: SyncEmailsOptions = {}): Promise<SyncEmailsResult> {
  const { organizationId, companyId, reset = false, minIntervalMs = 0 } = options;
  const companies = await prisma.company.findMany({
    where: {
      ...IMAP_ACCOUNT_WHERE,
      ...(organizationId ? { organizationId } : {}),
      ...(companyId ? { id: companyId } : {}),
    },
    select: ACCOUNT_SELECT,
  });

  const claimed: typeof companies = [];
  let busy = false;
  const now = new Date();
  for (const company of companies) {
    if (!isSyncDue(company, minIntervalMs, now)) continue; // sin escribir en la base
    if (await claimAccount(company.id, minIntervalMs)) claimed.push(company);
    else busy = true;
  }

  const result: SyncEmailsResult = {
    accounts: companies.length,
    companiesProcessed: claimed.length,
    skippedReason: claimed.length ? null : !companies.length ? "no-imap" : busy ? "busy" : "recent",
    newEmailsFetched: 0,
    errors: [],
    lastSyncedAt: latest(companies.map((c) => c.lastEmailSyncAt)),
  };
  if (!claimed.length) return result;

  try {
    const { ImapFlow } = await import("imapflow");
    const { simpleParser } = await import("mailparser");

    if (reset) {
      const ids = claimed.map((c) => c.id);
      // Registros con direcciones corruptas: se borran aquí, con las cuentas ya reservadas, para que se vuelvan a traer.
      await prisma.email.deleteMany({
        where: {
          companyId: { in: ids },
          OR: [{ fromAddress: { contains: "undefined" } }, { toAddress: { contains: "undefined" } }],
        },
      });
      await prisma.company.updateMany({ where: { id: { in: ids } }, data: { imapLastUid: 0, imapSpamLastUid: 0 } });
      claimed.forEach((c) => {
        c.imapLastUid = 0;
        c.imapSpamLastUid = 0;
      });
    }

    for (const company of claimed) {
      let client: any = null;
      try {
        client = new ImapFlow({
          host: company.imapHost!,
          port: company.imapPort || 993,
          secure: company.imapSecure ?? true,
          auth: { user: company.imapUser!, pass: openMailSecret(company.imapPass) ?? "" },
          logger: false,
          // Disable TLS rejection in case of self-signed certs (common in corporate servers)
          tls: { rejectUnauthorized: false },
        });

        await client.connect();

        const companyRef = { id: company.id, name: company.name, organizationId: company.organizationId, imapUser: company.imapUser! };

        const inboxLastUid = company.imapLastUid ?? 0;
        const inboxResult = await syncMailbox(client, "INBOX", inboxLastUid, companyRef, simpleParser, {
          forceSpam: false,
          notifyOnNew: true,
          backfillAttachments: reset,
        });
        result.newEmailsFetched += inboxResult.fetched;
        if (inboxResult.newMaxUid > inboxLastUid) {
          await prisma.company.update({
            where: { id: company.id },
            data: { imapLastUid: inboxResult.newMaxUid },
          });
        }

        // Sync the server's real Spam/Junk folder, if one can be found. A failure here
        // (missing folder, permissions, transient error) must not affect the INBOX sync above.
        try {
          const spamMailboxPath = await findSpamMailboxPath(client);
          if (spamMailboxPath) {
            const spamLastUid = company.imapSpamLastUid ?? 0;
            const spamResult = await syncMailbox(client, spamMailboxPath, spamLastUid, companyRef, simpleParser, {
              forceSpam: true,
              notifyOnNew: false,
              backfillAttachments: reset,
            });
            result.newEmailsFetched += spamResult.fetched;
            if (spamResult.newMaxUid > spamLastUid) {
              await prisma.company.update({
                where: { id: company.id },
                data: { imapSpamLastUid: spamResult.newMaxUid },
              });
            }
          }
        } catch (spamErr: any) {
          console.error(`IMAP spam-folder sync error for ${company.name}:`, spamErr?.message || spamErr);
        }

        const syncedAt = new Date();
        await prisma.company.update({ where: { id: company.id }, data: { lastEmailSyncAt: syncedAt } });
        result.lastSyncedAt = syncedAt;

        await client.logout();
      } catch (err: any) {
        const msg = `${company.name}: ${err.message || "Error desconocido"}`;
        console.error("IMAP fetch error —", msg);
        result.errors.push(msg);
        client?.close();
      } finally {
        await prisma.company
          .updateMany({ where: { id: company.id }, data: { emailSyncLockUntil: null } })
          .catch((e) => console.error("No se pudo liberar el bloqueo de correo:", e?.message || e));
      }
    }
  } catch (error) {
    // Fallo antes o entre cuentas: no se dejan cuentas bloqueadas.
    await prisma.company
      .updateMany({ where: { id: { in: claimed.map((c) => c.id) } }, data: { emailSyncLockUntil: null } })
      .catch(() => {});
    throw error;
  }

  return result;
}
