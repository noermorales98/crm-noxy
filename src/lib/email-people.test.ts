import { test } from "node:test";
import assert from "node:assert/strict";
import { isAutomatedSender, nameParts, recipientLabel } from "./email-people.ts";

test("personas: los avisos automáticos no se ofrecen como contacto; las personas sí", () => {
  for (const a of ["no-reply@x.com", "noreply@x.com", "hola.noreply@x.com", "notifications@x.com", "noreply-ads@x.com", "mailer-daemon@x.com"]) assert.equal(isAutomatedSender(a), true, a);
  for (const a of ["ana@x.com", "reply.ana@x.com", "norelia@x.com", "hola@noreply.com", "alertina@x.com"]) assert.equal(isAutomatedSender(a), false, a);
});

test("personas: nombre y apellido salen del remitente, o del correo si no hay", () => {
  assert.deepEqual(nameParts("Ana Ruiz Paz", "a@b.com"), { firstName: "Ana", lastName: "Ruiz Paz" });
  assert.deepEqual(nameParts('"Ruiz, Ana"', "a@b.com"), { firstName: "Ana", lastName: "Ruiz" });
  assert.deepEqual(nameParts(null, "ana.ruiz@b.com"), { firstName: "ana", lastName: "ruiz" });
  assert.deepEqual(nameParts("ana@b.com", "ana@b.com"), { firstName: "ana", lastName: null });
});

test("personas: a quién va un correo, con el nombre del contacto si se conoce", () => {
  const names = new Map([["ana@x.com", "Ana Ruiz"]]);
  assert.equal(recipientLabel("Ana@X.com", names), "Ana Ruiz");
  assert.equal(recipientLabel("ana@x.com, b@x.com; c@x.com", names), "Ana Ruiz y 2 más");
  assert.equal(recipientLabel("otra@x.com", names), "otra@x.com");
  assert.equal(recipientLabel("", names), null);
});
