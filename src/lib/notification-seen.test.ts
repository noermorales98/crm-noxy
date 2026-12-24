import assert from "node:assert/strict";
import test from "node:test";
import { emailNotificationWhere, notificationIdsSeenAt } from "./notification-seen.ts";

const base = { link: null, entityId: null, isRead: false };

test("el filtro de un correo busca su id y, en avisos antiguos, asunto, remitente y momento", () => {
  const createdAt = new Date("2026-12-24T10:00:00Z");
  const where = emailNotificationWhere("org", { id: "e1", subject: "Hola", fromName: null, fromAddress: "a@b.test", createdAt });
  assert.equal(where.organizationId, "org");
  assert.equal(where.type, "NEW_EMAIL");
  assert.equal(where.isRead, false);
  assert.deepEqual(where.OR, [
    { entityId: "e1" },
    {
      entityId: null,
      title: "Hola",
      body: "De: a@b.test",
      createdAt: { gte: new Date("2026-12-24T09:59:00Z"), lte: new Date("2026-12-24T10:01:00Z") },
    },
  ]);
});

test("entrar en la página del aviso lo da por visto; otras páginas no", () => {
  const list = [
    { ...base, id: "lead", type: "NEW_FORM_LEAD", link: "/pipeline/d1", entityId: "d1" },
    { ...base, id: "digest", type: "DIGEST_ERROR", link: "/settings/digest" },
  ];
  assert.deepEqual(notificationIdsSeenAt(list, "/pipeline/d1"), ["lead"]);
  assert.deepEqual(notificationIdsSeenAt(list, "/pipeline"), []);
  assert.deepEqual(notificationIdsSeenAt(list, "/settings/digest"), ["digest"]);
});

test("ver la bandeja no da por leídos los correos", () => {
  assert.deepEqual(notificationIdsSeenAt([{ ...base, id: "m", type: "NEW_EMAIL", link: "/emails", entityId: "e1" }], "/emails"), []);
});

test("la ficha del contacto da por visto su aviso, y los ya leídos no se repiten", () => {
  const contact = { ...base, id: "c", type: "NEW_CONTACT", link: "/contacts", entityId: "c1" };
  assert.deepEqual(notificationIdsSeenAt([contact], "/contacts/c1"), ["c"]);
  assert.deepEqual(notificationIdsSeenAt([contact], "/contacts/c2"), []);
  assert.deepEqual(notificationIdsSeenAt([{ ...contact, isRead: true }], "/contacts/c1"), []);
});
