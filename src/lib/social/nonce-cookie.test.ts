import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { clearNonceOptions, readNonce, setNonceOptions, NONCE_COOKIE, NONCE_COOKIE_PATH } from "./nonce-cookie.ts";

test("la cookie se fija HttpOnly, Secure, Lax, acotada al callback y de 10 minutos", () => {
  assert.deepEqual(setNonceOptions(), { httpOnly: true, secure: true, sameSite: "lax", path: NONCE_COOKIE_PATH, maxAge: 600 });
  assert.equal(NONCE_COOKIE_PATH, "/api/social/callback/meta");
});

test("el borrado usa las mismas banderas y ruta con maxAge 0 (si no, el navegador no la quita)", () => {
  const { maxAge: setAge, ...setRest } = setNonceOptions();
  const { maxAge, ...clearRest } = clearNonceOptions();
  assert.equal(maxAge, 0);
  assert.ok(setAge > 0);
  assert.deepEqual(clearRest, setRest);
});

test("readNonce encuentra el valor entre otras cookies y tolera basura", () => {
  assert.equal(readNonce(`a=1; ${NONCE_COOKIE}=abc-123; b=2`), "abc-123");
  assert.equal(readNonce(null), "");
  assert.equal(readNonce("a=1"), "");
  assert.equal(readNonce(`${NONCE_COOKIE}=%E0%A4%A`), "", "% mal formado no lanza");
});
