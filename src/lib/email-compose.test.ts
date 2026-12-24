import assert from "node:assert/strict";
import test from "node:test";
import { addressesIn, composeHtml, forwardSubject, htmlToPlain, localInputToIso, looksLikeHtml, parseRecipients, quoteOf, replyAllCc, replySubject, rowDate, snippetOf, splitComposed, toEditable, toLocalInput, subjectParts, threadSubject } from "./email-compose.ts";
import { folderOf, formatWhen } from "../components/email/types.ts";

const original = {
  fromName: "Ana <b>",
  fromAddress: "ana@example.com",
  subject: "Hola & adiós",
  receivedAt: "2026-12-20T15:00:00.000Z",
  bodyHtml: '<!DOCTYPE html><html><head><meta charset="utf-8"><title>x</title><style>p{color:red}</style></head><body class="a"><p>Original</p><script>1</script></body></html>',
  bodyText: null,
};

test("los saltos de línea que escribe la persona llegan al correo", () => {
  assert.equal(composeHtml("Hola Ana:\n\nLínea 1\nLínea 2"), "<p>Hola Ana:</p><p>Línea 1<br>Línea 2</p>");
});

test("el HTML escrito a propósito se respeta; un «<» suelto es texto", () => {
  assert.equal(composeHtml("<p>Hola <b>Ana</b></p>"), "<p>Hola <b>Ana</b></p>");
  assert.equal(composeHtml("Hola\n\nUno\n<b>Dos</b>"), "<p>Hola</p><p>Uno<br><b>Dos</b></p>");
  assert.equal(looksLikeHtml("Precio < 100 y Hola <Ana>"), false);
  assert.equal(composeHtml("Hola <Ana>"), "<p>Hola &lt;Ana&gt;</p>");
});

test("la cita escapa los datos y quita el envoltorio del documento", () => {
  const quote = quoteOf(original);
  assert.match(quote, /Ana &lt;b&gt; &lt;ana@example\.com&gt;/);
  assert.match(quote, /Hola &amp; adiós/);
  assert.match(quote, /<p>Original<\/p>/);
  assert.doesNotMatch(quote, /<!doctype|<html|<head|<body|<meta|<title|<script/i);
});

test("un borrador de respuesta se vuelve a separar en texto y cita", () => {
  const quote = quoteOf(original);
  assert.deepEqual(splitComposed(composeHtml("Uno\n\nDos & tres", quote)), { body: "Uno\n\nDos & tres", quoteHtml: quote });
  assert.deepEqual(splitComposed(composeHtml("", quote)), { body: "", quoteHtml: quote });
});

test("toEditable: párrafos simples pasan a texto; con formato se deja el HTML", () => {
  assert.equal(toEditable("<p>Hola</p><p>Línea 1<br>Línea 2</p>"), "Hola\n\nLínea 1\nLínea 2");
  assert.equal(toEditable('<p style="color:red">Hola</p>'), '<p style="color:red">Hola</p>');
  assert.equal(toEditable("<p>&lt;b&gt;</p>"), "<p>&lt;b&gt;</p>");
});

test("htmlToPlain: listas con guion y sin estilos", () => {
  assert.equal(htmlToPlain("<style>a{}</style><p>Hola&nbsp;Ana</p>\n<ul><li>Uno</li><li>Dos</li></ul>"), "Hola Ana\n\n- Uno\n- Dos");
});

test("replySubject no repite «Re:»", () => {
  assert.equal(replySubject("RE: Hola"), "Re: Hola");
  assert.equal(replySubject("Re: Rv: Re: Rv: Re: Hola"), "Re: Hola");
  assert.equal(replySubject("Hola"), "Re: Hola");
});

test("parseRecipients admite varios y señala el que falla", () => {
  assert.deepEqual(parseRecipients("a@b.com; Ana <c@d.com>,"), { value: "a@b.com, Ana <c@d.com>", count: 2, invalid: [] });
  assert.deepEqual(parseRecipients("a@b.com, ana").invalid, ["ana"]);
  assert.equal(parseRecipients(" ").count, 0);
});

test("la hora programada es la de la persona, ida y vuelta", () => {
  const d = new Date(2026, 11, 24, 15, 30);
  assert.equal(toLocalInput(d), "2026-12-24T15:30");
  assert.equal(localInputToIso("2026-12-24T15:30"), d.toISOString());
  assert.equal(localInputToIso(""), undefined);
});

test("rowDate: hoy la hora, este año sin año, antes con año", () => {
  const now = new Date(2026, 11, 24, 18, 0);
  assert.match(rowDate(new Date(2026, 11, 24, 9, 5), now), /9:05/);
  assert.doesNotMatch(rowDate(new Date(2026, 11, 20), now), /2026/);
  assert.match(rowDate(new Date(2025, 11, 20), now), /2025/);
});

test("snippetOf: una línea, sin enlaces ni relleno invisible", () => {
  assert.equal(snippetOf("Hola\u200b\n\n[https://example.com/x?y=1]\n------\nVer  más"), "Hola Ver más");
  assert.equal(snippetOf(null), "");
});

test("responder a todos: sin quien escribe, sin la cuenta propia y sin repetidos", () => {
  const email = { fromAddress: "ana@x.com", toAddress: '"Ruiz, Yo" <Yo@noxy.com>, b@x.com', ccAddress: "B@x.com; c@x.com, ana@x.com" };
  assert.equal(replyAllCc(email, ["yo@noxy.com", null]), "b@x.com, c@x.com");
  assert.deepEqual(addressesIn(null), []);
  assert.equal(forwardSubject("RV: Re: Hola"), "Rv: Hola");
  assert.equal(forwardSubject("Hola"), "Rv: Hola");
});

test("la cita no repite imágenes incrustadas", () => {
  assert.doesNotMatch(quoteOf({ ...original, bodyHtml: '<p>a</p><img alt="x" src="data:image/png;base64,AAAA">' }), /data:image/);
});

test("conversación: los prefijos de respuesta y reenvío no cuentan; el resto del asunto sí", () => {
  for (const subject of ["Cotización web", "Re: Cotización web", "RE: Rv: re: Cotización  web", "Fwd: Cotización web", "Re[2]: Cotización web"]) assert.equal(threadSubject(subject), "cotización web", subject);
  assert.equal(threadSubject("Recibo: marzo"), "recibo: marzo");
  assert.equal(threadSubject("Re: "), "");
});

test("fechas: el año sale solo si no es el actual", () => {
  const now = new Date(2026, 11, 24);
  assert.doesNotMatch(formatWhen(new Date(2026, 2, 5, 9).toISOString(), now), /2026/);
  assert.match(formatWhen(new Date(2025, 2, 5, 9).toISOString(), now), /2025/);
});

test("carpeta de un correo: el spam manda sobre lo archivado", () => {
  const base = { type: "RECEIVED", isArchived: false, isSpam: false } as const;
  assert.equal(folderOf(base), "inbox");
  assert.equal(folderOf({ ...base, type: "SENT" }), "sent");
  assert.equal(folderOf({ ...base, isArchived: true, isSpam: true }), "spam");
  assert.equal(folderOf({ ...base, type: "SENT", isArchived: true }), "archived");
  assert.equal(folderOf({ ...base, type: "DRAFT" }), "drafts");
});

test("asunto en pantalla: sin prefijos, con lo último que se hizo", () => {
  assert.deepEqual(subjectParts("Re: Rv: Re: Cotización — Ana"), { text: "Cotización — Ana", kind: "reply" });
  assert.deepEqual(subjectParts("Fwd: Re: Hola"), { text: "Hola", kind: "forward" });
  assert.deepEqual(subjectParts("Reunión: lunes"), { text: "Reunión: lunes", kind: null });
  assert.deepEqual(subjectParts("Re: "), { text: "", kind: "reply" });
});
