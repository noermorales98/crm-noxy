import assert from "node:assert/strict";
import test from "node:test";
import { buildCancellationEmail, hasEmail } from "./appointment-cancel-email.ts";

test("buildCancellationEmail names the appointment and the local date", () => {
  const mail = buildCancellationEmail({ guestName: "Ana", title: "Revisión", startTime: new Date("2026-11-20T15:00:00Z"), timezone: "America/Cancun" });
  assert.equal(mail.subject, "Cita cancelada: Revisión");
  assert.match(mail.html, /Hola Ana/);
  assert.match(mail.html, /viernes, 20 de noviembre de 2026/);
  assert.match(mail.html, /10:00/);
});

test("buildCancellationEmail escapes what the guest or the team typed", () => {
  const mail = buildCancellationEmail({ guestName: "<b>Ana</b>", title: 'a"<script>', startTime: new Date("2026-11-20T15:00:00Z"), timezone: "No/Zone" });
  assert.doesNotMatch(mail.html, /<script>|<b>/);
  assert.match(mail.html, /UTC/, "an unknown zone falls back to UTC and says so");
});

test("hasEmail accepts real addresses only", () => {
  assert.equal(hasEmail("ana@x.com"), true);
  assert.equal(hasEmail(" ana@x.com "), true);
  assert.equal(hasEmail(""), false);
  assert.equal(hasEmail("sin correo"), false);
  assert.equal(hasEmail(null), false);
});
