// Redactar correo: reglas puras (sin red ni React). La persona escribe texto normal; aquí se convierte a HTML al
// enviar y la cita del correo original viaja aparte, para que nunca aparezca código en el cuadro de escribir.
import { textToHtml } from "./email-drafts.ts";

const HTML_TAG =
  /<\/?(?:p|br|div|span|a|b|i|u|strong|em|ul|ol|li|table|tbody|thead|tr|td|th|h[1-6]|img|hr|blockquote|pre|style|html|head|body|font|center|section|button)(?:\s[^<>]*)?\/?>/i;
/** Marca que separa lo escrito de la cita. Se guarda dentro del borrador para poder volver a separarlos. */
const QUOTE_OPEN = '<div class="noxy-quote">';
const QUOTE_CLOSE = "</div>";

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** ¿Lo escrito es HTML a propósito? «Hola <Ana>» no lo es: solo cuentan etiquetas reales. */
export const looksLikeHtml = (body: string): boolean => HTML_TAG.test(body);

/** Entidades → caracteres. «&amp;» va al final para no decodificar dos veces. */
const decode = (t: string) =>
  t
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&");

/** HTML → texto legible: párrafos separados y listas con guion. */
export function htmlToPlain(html: string): string {
  return decode(
    html
      .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<!--[\s\S]*?-->|<!doctype[^>]*>/gi, "")
      .replace(/\s*\n\s*/g, " ")
      .replace(/<br\s*\/?>\s*/gi, "\n")
      .replace(/<li\b[^>]*>\s*/gi, "- ")
      .replace(/<\/(?:li|tr|div)>\s*/gi, "\n")
      .replace(/<\/(?:p|h[1-6]|ul|ol|table|blockquote)>\s*/gi, "\n\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Lo que se muestra en el cuadro de escribir: texto si el HTML es solo párrafos y saltos; si lleva formato, se respeta tal cual. */
export function toEditable(html: string): string {
  if (!looksLikeHtml(html)) return decode(html);
  const rest = html.replace(/<\/?p>|<br\s*\/?>/gi, "");
  if (/<[^>]+>/.test(rest)) return html;
  const text = htmlToPlain(html);
  // «<p>&lt;b&gt;</p>» como texto se leería otra vez como HTML: en ese caso se deja el original.
  return looksLikeHtml(text) ? html : text;
}

const BLOCK_TAG = /<(?:p|br|div|ul|ol|table|h[1-6]|blockquote|pre|body|center|section)[\s/>]/i;

/** «Hola\n<b>Ana</b>»: etiquetas sueltas dentro de texto normal. Las etiquetas valen y los saltos de línea también. */
const inlineToHtml = (body: string) =>
  body.trim().split(/\n\s*\n/).map((paragraph) => `<p>${paragraph.trim().replace(/\n/g, "<br>")}</p>`).join("");

/** Une lo escrito y la cita en el HTML que se envía o se guarda. */
export function composeHtml(body: string, quoteHtml = ""): string {
  const own = !looksLikeHtml(body) ? textToHtml(body) : BLOCK_TAG.test(body) ? body : inlineToHtml(body);
  return quoteHtml ? `${own}${QUOTE_OPEN}${quoteHtml}${QUOTE_CLOSE}` : own;
}

/** Separa un borrador guardado en lo escrito y su cita. */
export function splitComposed(html: string): { body: string; quoteHtml: string } {
  const at = html.indexOf(QUOTE_OPEN);
  if (at === -1) return { body: toEditable(html), quoteHtml: "" };
  const quote = html.slice(at + QUOTE_OPEN.length);
  return {
    body: toEditable(html.slice(0, at)),
    quoteHtml: quote.endsWith(QUOTE_CLOSE) ? quote.slice(0, -QUOTE_CLOSE.length) : quote,
  };
}

type Quotable = { fromName: string | null; fromAddress: string; subject: string; receivedAt: string; bodyHtml: string | null; bodyText: string | null };

/** Cita del correo original: quién, cuándo y qué, con los datos escapados y sin el envoltorio de documento. */
export function quoteOf(email: Quotable): string {
  const original = email.bodyHtml
    ? email.bodyHtml
        .replace(/<!doctype[^>]*>/gi, "")
        .replace(/<(script|title)\b[\s\S]*?<\/\1>/gi, "")
        // Imágenes incrustadas: pesan megas y repetirlas en cada respuesta no aporta.
        .replace(/<img\b[^>]*\bsrc\s*=\s*["']?data:[^>]*>/gi, "")
        .replace(/<\/?(?:html|head|body)(?:\s[^>]*)?>|<(?:meta|link|base)\b[^>]*>/gi, "")
        .trim()
    : textToHtml(email.bodyText ?? "");
  const when = new Date(email.receivedAt).toLocaleString("es-MX", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const who = email.fromName ? `${email.fromName} <${email.fromAddress}>` : email.fromAddress;
  return `<hr><p><b>De:</b> ${esc(who)}<br><b>Fecha:</b> ${esc(when)}<br><b>Asunto:</b> ${esc(email.subject)}</p><blockquote>${original}</blockquote>`;
}

/** Direcciones sueltas dentro de una cabecera («"Ruiz, Ana" <a@b.com>, c@d.com»), sin repetir y en minúsculas. */
export const addressesIn = (raw: string | null | undefined): string[] => [
  ...new Set((raw ?? "").toLowerCase().match(/[^\s<>,;"'()]+@[^\s<>,;"'()]+\.[^\s<>,;"'()]+/g) ?? []),
];

/** «Responder a todos»: quién más va en copia, sin la persona a la que se responde ni las cuentas propias. */
export function replyAllCc(email: { fromAddress: string; toAddress: string; ccAddress: string | null }, own: Array<string | null | undefined>): string {
  const skip = new Set([...addressesIn(email.fromAddress), ...own.flatMap((o) => addressesIn(o))]);
  return addressesIn(`${email.toAddress},${email.ccAddress ?? ""}`).filter((a) => !skip.has(a)).join(", ");
}



const SUBJECT_PREFIX = /^(?:\s*(?:re|rv|fwd?)\s*(?:\[\d+\])?\s*:)+\s*/i;

/** Asunto sin la cadena de «Re: Rv: Re:», y si lo último fue responder o reenviar. */
export function subjectParts(subject: string): { text: string; kind: "reply" | "forward" | null } {
  const prefix = subject.match(SUBJECT_PREFIX)?.[0] ?? "";
  return { text: subject.slice(prefix.length).trim(), kind: !prefix ? null : /^\s*re/i.test(prefix) ? "reply" : "forward" };
}

/** Un solo prefijo, aunque el original ya traiga varios. */
export const replySubject = (subject: string): string => `Re: ${subjectParts(subject).text}`;
export const forwardSubject = (subject: string): string => `Rv: ${subjectParts(subject).text}`;

/** Para reconocer los correos de una misma conversación. */
export const threadSubject = (subject: string): string => subjectParts(subject).text.replace(/\s+/g, " ").toLowerCase();

const ADDRESS = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** Destinatarios separados por coma o punto y coma. Devuelve la lista normalizada y los que no son un correo. */
export function parseRecipients(raw: string): { value: string; count: number; invalid: string[] } {
  const parts = raw.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  const invalid = parts.filter((p) => !ADDRESS.test(p.match(/<([^<>]+)>$/)?.[1]?.trim() ?? p));
  return { value: parts.join(", "), count: parts.length, invalid };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Fecha en el formato de `datetime-local`, en la hora de la persona (no en UTC). */
export const toLocalInput = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Valor de `datetime-local` → instante exacto. Sin esto el servidor (en UTC) leería otra hora. */
export function localInputToIso(value: string): string | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** Fecha de una fila de la lista: hoy, la hora; este año, día y mes; antes, también el año. */
export function rowDate(value: string | Date, now = new Date()): string {
  const d = new Date(value);
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** Extracto de una fila: una línea, sin direcciones web largas ni caracteres invisibles de relleno. */
export function snippetOf(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/[<[(]?https?:\/\/\S+/gi, " ")
    .replace(/[\u00AD\u034F\u200B-\u200F\u2060\uFEFF]/g, "")
    .replace(/[-_=*]{4,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}
