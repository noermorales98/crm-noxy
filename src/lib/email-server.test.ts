import assert from "node:assert/strict";
import test from "node:test";
import { parseAttachments } from "./email-attachments.ts";
import { mailErrorMessage } from "./email-errors.ts";

const b64 = (n: number) => Buffer.alloc(n, 1).toString("base64");

test("adjuntos: sin adjuntos es válido y uno correcto conserva nombre, tipo y contenido", () => {
  assert.deepEqual(parseAttachments(undefined), { ok: true, files: [] });
  const r = parseAttachments([{ filename: "a.pdf", contentType: "application/pdf", data: b64(3) }]);
  assert.ok(r.ok);
  assert.equal(r.files[0].content.length, 3);
  assert.equal(r.files[0].contentType, "application/pdf");
});

test("adjuntos: rechaza vacíos, enormes, demasiados y formas raras", () => {
  for (const bad of ["x", [null], [{ filename: "a", data: "" }], [{ filename: "a", data: b64(10 * 1024 * 1024 + 1) }], Array(11).fill({ filename: "a", data: b64(1) })]) {
    assert.equal(parseAttachments(bad).ok, false);
  }
  const big = { filename: "a", data: b64(9 * 1024 * 1024) };
  assert.equal(parseAttachments([big, big, big]).ok, false);
});

test("los fallos del servidor se explican sin mostrar el mensaje crudo", () => {
  assert.match(mailErrorMessage({ code: "EAUTH", message: "Invalid login: 535 5.7.8" }), /contraseña/);
  assert.match(mailErrorMessage({ code: "ETIMEDOUT" }), /no responde/);
  assert.match(mailErrorMessage({ code: "EENVELOPE" }), /direcciones/);
  assert.doesNotMatch(mailErrorMessage(new Error("prisma secret xyz")), /xyz/);
});
