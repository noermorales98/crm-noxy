import type { PrismaClient } from "@prisma/client";
import { createKbPageIn } from "./kb-create.ts";
import { KB_LIVE } from "./kb-live.ts";
import { lockOrgDocs } from "./kb-trash.ts";
import { trashCutoff } from "./kb-trash-plan.ts";

/** Notas de citas guardadas en Docs. Una nota, un documento: es una copia, y editarla no cambia la cita. */
export const MEETINGS_KEY = "MEETINGS";
export const MEETINGS_TITLE = "Reuniones";

export type NoteDocState = { state: "none" } | { state: "saved"; pageId: string } | { state: "trashed"; rootId: string; rootTitle: string };

/** Nunca se piden las notas privadas: lo que no se lee no se puede copiar. */
const NOTE = {
  id: true,
  title: true,
  summary: true,
  startedAt: true,
  appointment: { select: { id: true, title: true, guestName: true, startTime: true, timezone: true, contact: { select: { id: true, companyId: true } } } },
} as const;

type Reader = Pick<PrismaClient, "granolaNote" | "client" | "kbPage">;

async function readNote(db: Reader, organizationId: string, noteId: string) {
  const note = await db.granolaNote.findFirst({ where: { id: noteId, organizationId, appointmentId: { not: null } }, select: NOTE });
  return note?.appointment ? { ...note, appointment: note.appointment } : null;
}

/** El cliente de la cita, solo si su contacto o su empresa llevan a uno y nada más que uno. */
async function clientOf(db: Reader, organizationId: string, contact: { id: string; companyId: string | null } | null) {
  if (!contact) return null;
  const found = await db.client.findMany({
    where: { organizationId, OR: [{ contactId: contact.id }, ...(contact.companyId ? [{ companyId: contact.companyId }] : [])] },
    select: { id: true, name: true },
    take: 2,
  });
  return found.length === 1 ? found[0] : null;
}

async function docState(db: Reader, organizationId: string, noteId: string): Promise<NoteDocState> {
  const page = await db.kbPage.findFirst({
    // KB_LIVE_CHECKED: aquí interesa también si está en la papelera.
    where: { organizationId, sourceNoteId: noteId },
    select: { id: true, title: true, deletedAt: true, trashRootId: true },
  });
  if (!page) return { state: "none" };
  if (!page.deletedAt) return { state: "saved", pageId: page.id };
  // Caducado: ya no se puede recuperar, así que cuenta como si no estuviera.
  if (page.deletedAt < trashCutoff(new Date())) return { state: "none" };
  const root = await db.kbPage.findFirst({ where: { organizationId, id: page.trashRootId ?? page.id, deletedAt: { not: null } }, select: { id: true, title: true } });
  return { state: "trashed", rootId: root?.id ?? page.id, rootTitle: root?.title ?? page.title };
}

/** Se sigue usando aunque se renombre o se mueva; si está en la papelera, se hace otra. */
const findFolder = (db: Reader, organizationId: string) =>
  db.kbPage.findFirst({
    where: { ...KB_LIVE, organizationId, isFolder: true, OR: [{ systemKey: MEETINGS_KEY }, { parentId: null, title: MEETINGS_TITLE }] },
    // La marcada gana a una que solo se llame igual.
    orderBy: [{ systemKey: "desc" }, { createdAt: "asc" }],
    select: { id: true, title: true, systemKey: true },
  });

export async function previewNoteDoc(db: PrismaClient, organizationId: string, noteId: string) {
  const note = await readNote(db, organizationId, noteId);
  if (!note) return null;
  const [doc, folder, client] = await Promise.all([docState(db, organizationId, noteId), findFolder(db, organizationId), clientOf(db, organizationId, note.appointment.contact)]);
  return { doc, empty: !note.summary?.trim(), folder: folder && { id: folder.id, title: folder.title }, client: client?.name ?? null };
}

/** El texto viene de fuera: una imagen externa avisaría a su servidor cada vez que alguien abre el documento. Queda como enlace. */
export const withoutImages = (markdown: string) => markdown.replace(/!+\[/g, "[").replace(/\[\s*\](?=[([])/g, "[Imagen]");

function docTitle(note: { title: string | null; appointment: { title: string | null; guestName: string; startTime: Date; timezone: string } }): string {
  const { appointment } = note;
  const name = note.title?.trim() || appointment.title?.trim() || `Reunión con ${appointment.guestName}`;
  let day: string;
  try {
    day = appointment.startTime.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: appointment.timezone });
  } catch {
    day = appointment.startTime.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
  }
  return `${name.slice(0, 160)} · ${day}`;
}

export type SavedNote = { ok: true; pageId: string; created: boolean } | { ok: false; reason: "missing" | "empty" | "trashed" };

export async function saveNoteDoc(db: PrismaClient, organizationId: string, noteId: string): Promise<SavedNote> {
  return db.$transaction(
    async (tx) => {
      // Dos personas a la vez no crean dos carpetas ni dos documentos.
      await lockOrgDocs(tx, organizationId);
      const note = await readNote(tx, organizationId, noteId);
      if (!note) return { ok: false, reason: "missing" };
      const doc = await docState(tx, organizationId, noteId);
      if (doc.state === "saved") return { ok: true, pageId: doc.pageId, created: false };
      if (doc.state === "trashed") return { ok: false, reason: "trashed" };
      const content = note.summary && withoutImages(note.summary).trim();
      if (!content) return { ok: false, reason: "empty" };
      await tx.kbPage.deleteMany({ where: { organizationId, sourceNoteId: noteId, deletedAt: { not: null } } });

      let folder = await findFolder(tx, organizationId);
      if (!folder) {
        const made = await createKbPageIn(tx, { organizationId, title: MEETINGS_TITLE, isFolder: true, content: "", systemKey: MEETINGS_KEY });
        if (!made.ok) throw new Error("No se pudo crear la carpeta Reuniones");
        folder = made.page;
      } else if (!folder.systemKey) {
        await tx.$executeRaw`UPDATE KbPage SET systemKey = ${MEETINGS_KEY} WHERE id = ${folder.id} AND organizationId = ${organizationId}`;
      }
      const client = await clientOf(tx, organizationId, note.appointment.contact);
      const made = await createKbPageIn(tx, {
        organizationId,
        parentId: folder.id,
        title: docTitle(note),
        content,
        sourceNoteId: note.id,
        sourceAppointmentId: note.appointment.id,
        relations: client ? [{ entityType: "CLIENT", entityId: client.id, entityLabel: client.name }] : [],
      });
      if (!made.ok) throw new Error("No se pudo crear el documento de la reunión");
      return { ok: true, pageId: made.page.id, created: true };
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}
