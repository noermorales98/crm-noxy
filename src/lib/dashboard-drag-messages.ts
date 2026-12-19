/**
 * Textos de lector de pantalla para reordenar widgets en el modo edición de Inicio. La librería de arrastre
 * los trae en inglés; aquí van en español. Las posiciones se dicen en base 1.
 */
export const DRAG_INSTRUCTIONS =
  "Pulsa espacio para coger el widget. Muévelo con las flechas y vuelve a pulsar espacio para soltarlo. Escape cancela el movimiento.";

export const TAB_DRAG_INSTRUCTIONS =
  "Pulsa espacio para coger la pestaña. Muévela con las flechas y vuelve a pulsar espacio para soltarla. Escape cancela el movimiento.";

export type DragEndReason = "DROP" | "CANCEL";

const place = (index: number, total: number) => `posición ${index + 1} de ${total}`;

export function startMessage(label: string, from: number, total: number): string {
  return `Has cogido «${label}», ${place(from, total)}. Muévelo con las flechas.`;
}

/** `to` es null cuando el widget está fuera de su grupo (las cifras y los widgets no se mezclan). */
export function updateMessage(label: string, to: number | null, total: number): string {
  if (to === null) return `«${label}» está fuera de su grupo. Solo puedes moverlo dentro de su grupo.`;
  return `«${label}» en ${place(to, total)}.`;
}

export function endMessage({ label, from, to, total, reason }: { label: string; from: number; to: number | null; total: number; reason: DragEndReason }): string {
  if (reason === "CANCEL") return `Movimiento cancelado. «${label}» vuelve a la ${place(from, total)}.`;
  if (to === null || to === from) return `Has soltado «${label}» en su posición original, ${from + 1} de ${total}. Sin cambios.`;
  return `Has soltado «${label}» en la ${place(to, total)}.`;
}

/** Anuncio tras Subir/Bajar (sin arrastre): el lector de pantalla oye dónde quedó el widget. */
export function moveMessage(label: string, to: number, total: number): string {
  return `«${label}» movido a la ${place(to, total)}.`;
}
