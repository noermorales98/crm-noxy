// Nombre automático de un chat a partir de su primer mensaje. Puro.
/** Lo que cabe en la barra lateral: más largo se cortaba, y varios chats se veían iguales. */
export const CHAT_TITLE_LIMIT = 30;

/** De un mensaje larguísimo basta el principio. */
const HEAD = 300;

// Arranques que no dicen de qué trata el chat: en la barra lateral se comían las primeras palabras de todos.
const GREETING = /^(hola|oye|buen[oa]s (d[ií]as|tardes|noches)|por favor)[\s,:]+/i;
const REQUEST = /^(me puedes|puedes|podr[ií]as|dame|hazme|mu[eé]stra(me|nos)|mostrar(me|nos)?|ens[eé][nñ]a(me|r|rme)|dime|decirme|necesito que|necesito saber|necesito ver|necesito|quiero que|quiero saber|quiero ver|quiero|ay[uú]dame a|ay[uú]dame con)[\s,:]+/i;
// Solo en minúscula: en «La Casa Azul» es parte del nombre.
const ARTICLE = /^(el|la|los|las|mis?) (?=\S)/;
// «Qué citas tengo mañana» → «Citas mañana». Solo con estos verbos: quitar otros cambia lo que se entiende.
const ASKED = /^(?:qu[eé]|cu[aá]les) (?!d[ií]as? |horas? |tal |tan |tanto |m[aá]s )(\p{L}+) (?:tengo|tenemos|hay|est[aá]n?|van?|faltan?(?= por )|quedan?(?= por ))(?= |$)/iu;
// «Cuántas cotizaciones tengo pendientes» → «Cotizaciones pendientes»; sin nada detrás se queda «Cuántas cotizaciones».
const COUNTED = /^cu[aá]nt[oa]s (\p{L}+) (?:tengo|tenemos|hay|est[aá]n)(?= )/iu;
const COUNTED_ALL = /^(cu[aá]nt[oa]s \p{L}+) (?:tengo|tenemos|hay)$/iu;

function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  // Un emoji ocupa dos: si el corte lo parte, se va entero.
  const cut = text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "");
  // Si el corte cae justo al final de una palabra, esa palabra se queda entera.
  const space = text[max - 1] === " " ? cut.length : cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, "")}…`;
}

/** «Hola, ¿me puedes decir…?» → sin saludos ni signos, con mayúscula y cortado en una palabra entera. */
export function chatTitle(message: string, max = CHAT_TITLE_LIMIT): string {
  const flat = message.slice(0, HEAD).replace(/\s+/g, " ").trim();
  let t = flat.replace(/^\/([\p{L}\p{N}-]+):?\s*/u, (_, command: string) => `${command.replace(/-/g, " ")}: `).replace(/:\s*$/, "");
  for (let i = 0; i < 4; i++) {
    const start = t.replace(/^[¿¡\s]+/, "").replace(GREETING, "");
    const asked = start.replace(REQUEST, "");
    const next = asked === start ? start : asked.replace(ARTICLE, "");
    if (next === t) break;
    t = next;
  }
  t = t.replace(/[¿¡]/g, "").replace(/[?!.…\s]+$/, "").replace(ASKED, "$1").replace(COUNTED, "$1").replace(COUNTED_ALL, "$1");
  if (!t) t = flat || "Nueva conversación";
  return shorten(t.charAt(0).toLocaleUpperCase("es") + t.slice(1), max);
}

const same = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" }) === 0;

/** Si ya hay un chat con ese nombre, le añade la fecha; si también existe, la hora. Se acorta el nombre, nunca lo añadido. */
export function distinctTitle(title: string, taken: readonly string[], now: Date, timeZone: string): string {
  const free = (name: string) => !taken.some((other) => same(other.trim(), name));
  if (free(title)) return title;
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-MX", { ...options, timeZone }).format(now).replace(".", "");
  const day = part({ day: "numeric", month: "short" });
  const hour = part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const options = [day, hour, `${day} ${hour}`].map((mark) => `${shorten(title, CHAT_TITLE_LIMIT - mark.length - 3)} · ${mark}`);
  return options.find(free) ?? options[2];
}
