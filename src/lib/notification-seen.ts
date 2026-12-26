// Una notificación deja de estar pendiente cuando la persona ya vio aquello de lo que avisa,
// aunque no haya pulsado el aviso.

import { isTeamNotice } from "./team-notice.ts";

/** Los avisos de correo anteriores no guardaban qué correo era: se reconocen por asunto, remitente y momento. */
const LEGACY_WINDOW_MS = 60_000;

export type SeenEmail = {
  id: string;
  subject: string;
  fromName: string | null;
  fromAddress: string;
  createdAt: Date;
};

export function newEmailNotificationText(email: Pick<SeenEmail, "subject" | "fromName" | "fromAddress">) {
  return { title: email.subject, body: `De: ${email.fromName || email.fromAddress}` };
}

/** Filtro de los avisos sin leer de un correo concreto. */
export function emailNotificationWhere(organizationId: string, email: SeenEmail) {
  return {
    organizationId,
    type: "NEW_EMAIL" as const,
    isRead: false,
    OR: [
      { entityId: email.id },
      {
        entityId: null,
        ...newEmailNotificationText(email),
        createdAt: {
          gte: new Date(email.createdAt.getTime() - LEGACY_WINDOW_MS),
          lte: new Date(email.createdAt.getTime() + LEGACY_WINDOW_MS),
        },
      },
    ],
  };
}

type PathNotification = { id: string; type: string; link: string | null; entityId: string | null; isRead: boolean };

/**
 * Avisos sin leer que quedan vistos al entrar en una página: la misma a la que lleva el aviso, o la ficha del contacto.
 * Los de correo no cuentan: ver la bandeja no es leer el correo; se marcan al abrirlo.
 */
export function notificationIdsSeenAt(notifications: PathNotification[], pathname: string): string[] {
  return notifications
    .filter((n) => {
      // Un aviso al equipo tampoco: la campana es de todos y que uno pase por esa pantalla no lo da por leído para el resto.
      if (n.isRead || n.type === "NEW_EMAIL" || isTeamNotice(n)) return false;
      if (n.link === pathname) return true;
      return n.type === "NEW_CONTACT" && n.entityId !== null && pathname === `/contacts/${n.entityId}`;
    })
    .map((n) => n.id);
}
