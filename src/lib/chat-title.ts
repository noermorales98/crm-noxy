// Nombre automático de un chat a partir de su primer mensaje. Puro.
export const CHAT_TITLE_LIMIT = 60;

// Arranques que no dicen de qué trata el chat: en la barra lateral se comían las primeras palabras de todos.
const FILLER = /^(hola|oye|buen[oa]s (d[ií]as|tardes|noches)|por favor|me puedes|puedes|podr[ií]as|dame|hazme|mu[eé]strame|ens[eé][nñ]ame|dime|necesito que|necesito|quiero que|quiero|ay[uú]dame a|ay[uú]dame con)[\s,:]+/i;

/** «Hola, ¿me puedes decir…?» → sin saludos ni signos, con mayúscula y cortado en una palabra entera. */
export function chatTitle(message: string, max = CHAT_TITLE_LIMIT): string {
  const flat = message.replace(/\s+/g, " ").trim();
  let t = flat.replace(/^\/([\p{L}\p{N}-]+)\s*/u, (_, command: string) => `${command.replace(/-/g, " ")}: `).replace(/:\s*$/, "");
  for (let i = 0; i < 4; i++) {
    const next = t.replace(/^[¿¡\s]+/, "").replace(FILLER, "");
    if (next === t) break;
    t = next;
  }
  t = t.replace(/[¿¡]/g, "").replace(/[?!.…\s]+$/, "");
  if (!t) t = flat || "Nueva conversación";
  t = t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, "")}…`;
}
