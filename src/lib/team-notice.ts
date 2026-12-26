// Aviso al equipo: una nota corta que sale en la campana de toda la organización.
// La campana es compartida (un aviso no tiene destinatario propio), así que siempre lo ve el equipo entero.
import type { PrismaClient } from "@prisma/client";

export const NOTICE_TITLE_MAX = 120;
export const NOTICE_MESSAGE_MAX = 400;
const WINDOW_MS = 10 * 60_000;
const MAX_IN_WINDOW = 5;
const PREFIX = "aviso:";

export type TeamNotice = { id: string; title: string; message: string; link: string | null; organizationId: string; audience: number };
export type NoticeResult = { ok: true; data: TeamNotice } | { ok: false; error: string };

/** Quién lo escribió, guardado en `entityId`: distingue estos avisos de los automáticos sin cambiar la base de datos. */
export const teamNoticeEntity = (userId: string) => `${PREFIX}${userId}`;
export const isTeamNotice = (notification: { entityId: string | null }) => Boolean(notification.entityId?.startsWith(PREFIX));

/** Un doble toque en «Revisar aviso» puede caer sobre «Enviar», que en el teléfono ocupa el mismo sitio: no cuenta. */
export const SEND_GUARD_MS = 600;
export const deliberateSend = (shownAt: number, clickedAt: number, clicks: number) => clicks <= 1 && clickedAt - shownAt >= SEND_GUARD_MS;

/** Solo una pantalla del CRM: nada de otro sitio, ni de la API. */
export function noticeLink(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 180 || !/^\/(?![/\\])/.test(raw) || /[\\\s\u0000-\u001f]/.test(raw)) return null;
  try {
    const url = new URL(raw, "https://noxy.invalid");
    if (url.origin !== "https://noxy.invalid" || url.pathname.startsWith("//") || /^\/api(\/|$)/.test(url.pathname)) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export function parseTeamNotice(body: unknown): NoticeResult {
  const raw = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const fail = (error: string): NoticeResult => ({ ok: false, error });
  const title = typeof raw.title === "string" ? raw.title.replace(/\s+/g, " ").trim() : "";
  const message = typeof raw.message === "string" ? raw.message.trim() : "";
  if (!title) return fail("Escribe qué quieres avisar.");
  if (title.length > NOTICE_TITLE_MAX) return fail(`El aviso admite ${NOTICE_TITLE_MAX} letras.`);
  if (message.length > NOTICE_MESSAGE_MAX) return fail(`El detalle admite ${NOTICE_MESSAGE_MAX} letras.`);
  const link = raw.link === undefined || raw.link === null || raw.link === "" ? null : noticeLink(raw.link);
  if (raw.link && !link) return fail("El enlace no es de una pantalla del CRM.");
  // Lo que se revisó antes de confirmar viaja con el envío: sin eso, no se manda.
  if (typeof raw.organizationId !== "string" || !raw.organizationId || !Number.isInteger(raw.audience)) return fail("Revisa el aviso antes de enviarlo.");
  if (typeof raw.id !== "string" || !/^[a-z0-9-]{16,40}$/i.test(raw.id)) return fail("Revisa el aviso antes de enviarlo.");
  return { ok: true, data: { id: raw.id, title, message, link, organizationId: raw.organizationId, audience: raw.audience as number } };
}

export type NoticeDb = Pick<PrismaClient, "organizationMember" | "notification">;
export type NoticeAudience = { organizationId: string; organization: string; people: string[] };

const personName = (user: { name: string | null; email: string }) => user.name?.trim() || user.email;

/** A quién llega: todo el equipo de la organización abierta. `null` si quien pregunta ya no es parte de ella. */
export async function teamNoticeAudience(db: NoticeDb, organizationId: string, userId: string): Promise<(NoticeAudience & { sender: string }) | null> {
  const members = await db.organizationMember.findMany({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
    take: 500,
    select: { userId: true, user: { select: { name: true, email: true } }, organization: { select: { name: true } } },
  });
  const me = members.find((member) => member.userId === userId);
  if (!me) return null;
  return { organizationId, organization: me.organization.name, sender: personName(me.user), people: members.map((member) => personName(member.user)) };
}

export type SendResult = { ok: true; sent: number } | { ok: false; status: number; error: string };

/**
 * Guarda el aviso. Comprueba en la base —no en la sesión— que quien envía sigue en el equipo, y que la organización
 * y el número de personas son los que se vieron al revisar. El `id` lo pone el navegador: un doble envío no duplica.
 */
export async function sendTeamNotice(db: NoticeDb, current: { organizationId: string; userId: string }, notice: TeamNotice, now = new Date()): Promise<SendResult> {
  if (notice.organizationId !== current.organizationId) return { ok: false, status: 409, error: "Cambiaste de cuenta en otra pestaña. Revisa el aviso otra vez." };
  const audience = await teamNoticeAudience(db, current.organizationId, current.userId);
  if (!audience) return { ok: false, status: 403, error: "Ya no formas parte de este equipo." };
  const entityId = teamNoticeEntity(current.userId);
  const { organizationId } = current;
  const body = `De ${audience.sender}${notice.message ? `: ${notice.message}` : ""}`;
  // El mismo aviso ya guardado es un éxito. Si se editó tras un corte, el anterior sí salió: hay que decirlo, no fingir que salió el nuevo.
  const earlier = async (): Promise<SendResult | null> => {
    const saved = await db.notification.findFirst({ where: { id: notice.id, organizationId, entityId }, select: { title: true, body: true, link: true } });
    if (!saved) return null;
    if (saved.title === notice.title && saved.body === body && saved.link === notice.link) return { ok: true, sent: audience.people.length };
    return { ok: false, status: 409, error: `Este aviso ya se había enviado como «${saved.title}». Si envías el nuevo, el equipo verá los dos.` };
  };
  const before = await earlier();
  if (before) return before;
  if (audience.people.length !== notice.audience) return { ok: false, status: 409, error: "El equipo cambió mientras escribías. Revisa a quién le llega." };
  const recent = await db.notification.count({ where: { organizationId, entityId, createdAt: { gte: new Date(now.getTime() - WINDOW_MS) } } });
  if (recent >= MAX_IN_WINDOW) return { ok: false, status: 429, error: "Enviaste varios avisos seguidos. Espera unos minutos." };

  try {
    await db.notification.create({
      // Reutiliza el tipo de `notifyKbSuggestion`: uno propio exigiría cambiar la base de datos.
      data: { id: notice.id, organizationId, type: "NEW_FORM_LEAD", title: notice.title, body, link: notice.link, entityId },
    });
  } catch (error) {
    // Dos clics a la vez: el segundo choca con el mismo id. Solo es un éxito si ese aviso es el suyo.
    if ((error as { code?: string }).code !== "P2002") throw error;
    return (await earlier()) ?? { ok: false, status: 409, error: "No se pudo enviar. Revisa el aviso otra vez." };
  }
  return { ok: true, sent: audience.people.length };
}
