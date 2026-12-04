// Vínculo con el calendario de contenido (T113). Regla pura: qué le pasa a la pieza según cómo quedó la publicación.
// La pieza pasa a «subido» SOLO cuando la publicación queda completa (todas las cuentas publicadas). Una parcial o fallida
// aún necesita acción de una persona, así que no cambia. Sin pieza vinculada no se toca nada.

export const PIECE_UPLOADED = "subido";

export function pieceStatusAfter(i: { postStatus: string; contentItemId?: string | null }): typeof PIECE_UPLOADED | null {
  if (!i.contentItemId) return null;
  return i.postStatus === "PUBLISHED" ? PIECE_UPLOADED : null;
}
