// Cuándo se borran los archivos de una publicación (T005). Pura.
export type TargetStatus = "PENDING" | "CLAIMED" | "PROCESSING" | "PUBLISHED" | "FAILED";
/** Clase del último fallo: PERMANENT (la red rechazó el archivo: reintentar no sirve), TRANSIENT (causa pasajera), UNKNOWN (resultado incierto), RECONNECT (acceso vencido). Vacía en filas de la fase 1. */
export type FailKind = "PERMANENT" | "TRANSIENT" | "UNKNOWN" | "RECONNECT";
export type TargetState = { status: TargetStatus; attempts: number; lastAttemptAt: Date | null; failKind?: FailKind | null };

/** Intentos máximos por destino (spec: «3 intentos»). */
export const MAX_ATTEMPTS = 3;
/** Ventana de reintento de un destino fallido: 7 días desde su último intento (plan §0). */
export const RETRY_WINDOW_MS = 7 * 24 * 3600 * 1000;
/** Una subida sin publicar se considera abandonada pasadas 24 h (spec: limpieza perezosa). */
export const ABANDONED_UPLOAD_MS = 24 * 3600 * 1000;

/** Un destino fallido aún puede reintentarse: le quedan intentos y no han pasado 7 días del último. */
export function retryWindowOpen(t: TargetState, now: Date): boolean {
  if (t.status !== "FAILED") return false;
  if (t.failKind === "PERMANENT") return false; // la red rechazó el archivo: ni solo ni a mano tiene sentido repetirlo
  if (t.attempts >= MAX_ATTEMPTS) return false;
  if (t.lastAttemptAt === null) return true;
  return now.getTime() - t.lastAttemptAt.getTime() <= RETRY_WINDOW_MS;
}

/**
 * El archivo de una publicación se borra cuando todos sus destinos terminaron:
 * publicados, o fallidos de forma definitiva. Nunca mientras algo esté pendiente,
 * en curso o con reintento posible, ni si no hay destinos.
 */
export function mediaDeletable(post: { targets: TargetState[] }, now: Date): boolean {
  if (post.targets.length === 0) return false;
  return post.targets.every((t) => t.status === "PUBLISHED" || (t.status === "FAILED" && !retryWindowOpen(t, now)));
}

/**
 * Subida que nadie publicó: sin publicación (o con una publicación solo preparada, DRAFT)
 * y con más de 24 h. Las publicaciones en curso, parciales o terminadas se rigen por `mediaDeletable`.
 */
export function isAbandonedUpload(
  media: { createdAt: Date; postId: string | null; postStatus?: string | null; deletedAt: Date | null },
  now: Date,
): boolean {
  if (media.deletedAt !== null) return false;
  const unpublished = media.postId === null || media.postStatus === "DRAFT";
  if (!unpublished) return false;
  return now.getTime() - media.createdAt.getTime() > ABANDONED_UPLOAD_MS;
}
