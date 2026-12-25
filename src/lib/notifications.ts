import { prisma } from "@/src/lib/db";
import { emailNotificationWhere, type SeenEmail } from "@/src/lib/notification-seen";

export type NotificationType = "NEW_EMAIL" | "NEW_CONTACT" | "NEW_FORM_LEAD" | "DIGEST_ERROR";

interface CreateNotificationParams {
  organizationId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  entityId?: string;
}

/**
 * Fire-and-forget notification creator. Call without await in API routes
 * to avoid blocking the response.
 */
export function createNotification(params: CreateNotificationParams): void {
  prisma.notification
    .create({
      data: {
        organizationId: params.organizationId,
        type: params.type,
        title: params.title,
        body: params.body,
        link: params.link,
        entityId: params.entityId,
      },
    })
    .catch((err) => console.error("createNotification error:", err));
}

/**
 * Marca como leídos los avisos de un correo que ya se abrió o se atendió y devuelve sus ids.
 * Si falla no rompe la acción sobre el correo: el aviso solo se queda pendiente.
 */
export async function markEmailNotificationsSeen(organizationId: string, email: SeenEmail): Promise<string[]> {
  try {
    const found = await prisma.notification.findMany({
      where: emailNotificationWhere(organizationId, email),
      select: { id: true },
    });
    const ids = found.map((n) => n.id);
    if (ids.length > 0) {
      await prisma.notification.updateMany({ where: { id: { in: ids }, organizationId }, data: { isRead: true } });
    }
    return ids;
  } catch (err) {
    console.error("markEmailNotificationsSeen error:", err);
    return [];
  }
}

/**
 * Avisa de que alguien dejó una sugerencia desde un enlace compartido de Docs. Un solo aviso por página mientras
 * nadie lo lea: diez notas seguidas no son diez avisos. Nunca lanza.
 *
 * Usa el tipo de lo que llega por una página pública (`NEW_FORM_LEAD`): uno propio exigiría cambiar la base de
 * datos. La campana lo distingue por su enlace a Docs.
 */
export async function notifyKbSuggestion({ organizationId, pageId, pageTitle, authorName }: { organizationId: string; pageId: string; pageTitle: string; authorName: string }): Promise<void> {
  try {
    const link = `/kb/${pageId}`;
    const waiting = await prisma.notification.findFirst({ where: { organizationId, entityId: pageId, link, isRead: false }, select: { id: true } });
    if (waiting) return;
    await prisma.notification.create({
      data: {
        organizationId,
        type: "NEW_FORM_LEAD",
        title: `Sugerencia nueva en «${pageTitle || "Sin título"}»`.slice(0, 190),
        body: `De ${authorName}`.slice(0, 500),
        link,
        entityId: pageId,
      },
    });
  } catch (err) {
    console.error("notifyKbSuggestion error:", err);
  }
}
