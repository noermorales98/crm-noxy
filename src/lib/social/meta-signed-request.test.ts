import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { parseSignedRequest } from "./meta-signed-request.ts";

const SECRET = "app-secret-de-prueba";
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
function make(payload: object, secret = SECRET): string {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(body).digest();
  return `${b64u(sig)}.${body}`;
}

test("vector válido → user_id", () => {
  assert.deepEqual(parseSignedRequest(make({ algorithm: "HMAC-SHA256", user_id: "12345", issued_at: 1 }), SECRET), { user_id: "12345" });
});

test("firma alterada o de otro secreto → null", () => {
  const ok = make({ algorithm: "HMAC-SHA256", user_id: "1" });
  const [sig, body] = ok.split(".");
  assert.equal(parseSignedRequest(`${sig.slice(0, -2)}AA.${body}`, SECRET), null);
  assert.equal(parseSignedRequest(make({ algorithm: "HMAC-SHA256", user_id: "1" }, "otro"), SECRET), null);
});

test("carga alterada con la firma original → null", () => {
  const [sig] = make({ algorithm: "HMAC-SHA256", user_id: "1" }).split(".");
  const forged = b64u(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: "999" }));
  assert.equal(parseSignedRequest(`${sig}.${forged}`, SECRET), null);
});

test("algoritmo distinto de HMAC-SHA256 → null, aunque la firma sea válida", () => {
  assert.equal(parseSignedRequest(make({ algorithm: "none", user_id: "1" }), SECRET), null);
  assert.equal(parseSignedRequest(make({ user_id: "1" }), SECRET), null);
  assert.equal(parseSignedRequest(make({ algorithm: "hmac-sha256", user_id: "1" }), SECRET), null);
});

test("user_id ausente, vacío o no texto → null", () => {
  assert.equal(parseSignedRequest(make({ algorithm: "HMAC-SHA256" }), SECRET), null);
  assert.equal(parseSignedRequest(make({ algorithm: "HMAC-SHA256", user_id: "" }), SECRET), null);
  assert.equal(parseSignedRequest(make({ algorithm: "HMAC-SHA256", user_id: 5 }), SECRET), null);
});

test("formato roto → null y nunca lanza", () => {
  for (const bad of ["", ".", "a", "a.b.c", "x.%%%", "%%%.x", "abc.e30"]) {
    assert.equal(parseSignedRequest(bad, SECRET), null, bad);
  }
  assert.equal(parseSignedRequest(`${b64u("x")}.${b64u("no es json")}`, SECRET), null);
});

test("secreto vacío → null (no valida con HMAC de clave vacía)", () => {
  assert.equal(parseSignedRequest(make({ algorithm: "HMAC-SHA256", user_id: "1" }, ""), ""), null);
});

test("firma con codificación no canónica → null", () => {
  const [sig, body] = make({ algorithm: "HMAC-SHA256", user_id: "1" }).split(".");
  const alt = nonCanonical(sig);
  assert.equal(Buffer.from(alt, "base64url").equals(Buffer.from(sig, "base64url")), true);
  assert.equal(parseSignedRequest(`${alt}.${body}`, SECRET), null);
});

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** Misma firma con el bit sobrante del último carácter volteado: decodifica igual pero no es canónica. */
function nonCanonical(sig: string): string {
  const i = B64.indexOf(sig[sig.length - 1]);
  return sig.slice(0, -1) + B64[i ^ 1];
}
