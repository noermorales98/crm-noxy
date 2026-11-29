/** Reglas puras de la sincronización de correo (sin base de datos ni IMAP). */

/** Mínimo entre sincronizaciones automáticas (al abrir el CRM o volver a la pestaña). */
export const AUTO_SYNC_MIN_INTERVAL_MS = 15 * 60_000;
/** Mínimo entre sincronizaciones pedidas con el botón «Actualizar». */
export const MANUAL_SYNC_MIN_INTERVAL_MS = 2 * 60_000;
/** El bloqueo de una cuenta caduca solo por si la función se corta a medias. */
export const SYNC_LOCK_MS = 5 * 60_000;

export type SyncState = { lastEmailSyncAt: Date | null; emailSyncAttemptAt: Date | null };

/** Cuenta tanto el último éxito como el último intento: un IMAP roto no se reintenta en cada visita. */
export function isSyncDue(state: SyncState, minIntervalMs: number, now = new Date()): boolean {
  if (minIntervalMs <= 0) return true;
  const limit = now.getTime() - minIntervalMs;
  return [state.lastEmailSyncAt, state.emailSyncAttemptAt].every((date) => !date || date.getTime() < limit);
}

export const requestMinInterval = ({ force, reset }: { force?: boolean; reset?: boolean }) =>
  force || reset ? MANUAL_SYNC_MIN_INTERVAL_MS : AUTO_SYNC_MIN_INTERVAL_MS;

/** `uidNext` es el UID que recibirá el próximo correo: si no supera `lastUid + 1`, no llegó nada. */
export const hasNewUids = (uidNext: number | undefined, lastUid: number) => uidNext === undefined || uidNext > lastUid + 1;

/** Un rango `n:*` de IMAP siempre incluye el último mensaje, aunque su UID sea menor que `n`. */
export const newUidMessages = <T extends { uid?: number }>(messages: T[], lastUid: number) =>
  messages.filter((m): m is T & { uid: number } => !!m.uid && m.uid > lastUid).sort((a, b) => a.uid - b.uid);

export type BodyPart = { disposition?: string; childNodes?: BodyPart[] };

/** ¿La estructura del mensaje trae un adjunto real? Permite saberlo sin descargar el cuerpo. */
export function hasAttachmentPart(part: BodyPart | undefined): boolean {
  if (!part) return false;
  if (part.disposition?.toLowerCase() === "attachment") return true;
  return (part.childNodes ?? []).some(hasAttachmentPart);
}
