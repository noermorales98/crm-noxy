import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { passwordChange, sameMailTarget } from "./mail-target.ts";

const saved = { host: "smtp.example.com", port: 465, user: "hola@example.com", secure: true, hasPassword: true };
const same = { host: "smtp.example.com", port: "465", user: "hola@example.com", secure: true };

test("cambiar servidor, puerto, usuario o seguridad sin contraseña obliga a escribirla", () => {
  for (const change of [{ host: "otro.example.net" }, { port: "25" }, { user: "otra@example.com" }, { secure: false }, { secure: "true" }, { user: "hola@example.com " }, { host: "smtp.example.com " }, { host: "smtp.ex\u0430mple.com" }, { host: ["smtp.example.com"], user: "x" }]) {
    const next = { ...same, ...change };
    assert.equal(sameMailTarget("smtp", saved, next), false, JSON.stringify(change));
    if (typeof next.host === "string") assert.equal(passwordChange("smtp", saved, next), "ask", JSON.stringify(change));
  }
});

test("la misma cuenta conserva la contraseña, y una nueva la cambia", () => {
  assert.equal(passwordChange("smtp", saved, same), "keep");
  assert.equal(passwordChange("smtp", saved, { ...same, host: "otro.example.net", password: "nueva" }), "replace");
});

test("puerto y seguridad vacíos valen lo mismo que los de siempre", () => {
  assert.ok(sameMailTarget("smtp", { ...saved, port: null, secure: null }, same));
  assert.ok(sameMailTarget("imap", { ...saved, port: null }, { ...same, port: "993" }));
  assert.ok(!sameMailTarget("imap", { ...saved, port: null }, same));
});

test("sin servidor, o sin contraseña previa, no queda ninguna guardada", () => {
  assert.equal(passwordChange("smtp", saved, { ...same, host: "" }), "clear");
  assert.equal(passwordChange("smtp", saved, { ...same, host: " ", password: "suelta" }), "clear");
  assert.equal(passwordChange("smtp", { ...saved, hasPassword: false }, { ...same, host: "otro.example.net" }), "clear");
  // Una contraseña que quedó suelta, sin servidor, no se estrena en otro.
  assert.equal(sameMailTarget("smtp", { ...saved, host: null }, { ...same, host: "" }), false);
  assert.equal(passwordChange("smtp", { ...saved, host: null }, same), "ask");
});

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

test("contrato: ninguna ruta usa la contraseña guardada sin comparar antes el servidor", () => {
  const probe = read("app/api/companies/[id]/smtp/test/route.ts");
  assert.equal(probe.match(/openMailSecret\(company\.smtpPass\)/g)?.length, 1);
  // Con la guardada se conecta a lo guardado, no a lo que manda quien prueba.
  assert.match(probe, /const target = body\.smtpPass\s*\? \{ host: smtpHost/);
  assert.match(probe, /: \{ host: company\.smtpHost/);
  assert.match(probe, /sameMailTarget\([\s\S]{0,400}\? openMailSecret\(company\.smtpPass\)/);
  for (const kind of ["smtp", "imap"]) {
    const route = read(`app/api/companies/[id]/${kind}/route.ts`);
    assert.match(route, new RegExp(`passwordChange\\(\\s*"${kind}"`));
    assert.match(route, /change === "ask"\) return NextResponse\.json\(\{ error: PASSWORD_AGAIN \}, \{ status: 400 \}\)/);
    assert.match(route, new RegExp(`change === "clear"\\) dataToUpdate\\.${kind}Pass = null`));
  }
});
