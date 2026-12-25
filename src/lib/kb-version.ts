/**
 * Huella del texto de una página de Docs. El editor la manda al guardar y el servidor la compara con lo que hay:
 * si no coincide, alguien cambió la página mientras tanto y no se pisa.
 * No se usa `updatedAt` porque también cambia al reordenar o al enviar a Notion, sin que cambie el texto.
 */
export type KbTextVersion = { title: string; content: string | null | undefined };

export function kbTextVersion({ title, content }: KbTextVersion): string {
  const text = `${title}\u0000${content ?? ""}`;
  // cyrb53: huella corta y rápida, sin uso de seguridad.
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}-${text.length}`;
}
