import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { openToken, sealToken } from "./token-vault.ts";

const KEY = "k".repeat(48);
function withKey<T>(value: string | undefined, fn: () => T): T {
  const prev = process.env.TOKEN_ENC_KEY;
  if (value === undefined) delete process.env.TOKEN_ENC_KEY;
  else process.env.TOKEN_ENC_KEY = value;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.TOKEN_ENC_KEY;
    else process.env.TOKEN_ENC_KEY = prev;
  }
}

test("ida y vuelta del token", () => {
  withKey(KEY, () => {
    const box = sealToken("EAAB-token-largo-🙂");
    assert.notEqual(box, "EAAB-token-largo-🙂");
    assert.ok(!box.includes("EAAB"));
    assert.equal(openToken(box), "EAAB-token-largo-🙂");
  });
});

test("dos cifrados del mismo token difieren (nonce aleatorio)", () => {
  withKey(KEY, () => assert.notEqual(sealToken("abc"), sealToken("abc")));
});

test("clave equivocada o caja manipulada → null", () => {
  const box = withKey(KEY, () => sealToken("abc"));
  assert.equal(withKey("otra-clave-distinta-de-48-caracteres-xxxxxxxxx", () => openToken(box)), null);
  const parts = box.split(":");
  parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
  assert.equal(withKey(KEY, () => openToken(parts.join(":"))), null);
  assert.equal(withKey(KEY, () => openToken("basura")), null);
});

test("falta TOKEN_ENC_KEY → error claro, no usa AUTH_SECRET como respaldo", () => {
  const prevAuth = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "auth-secret-presente";
  try {
    assert.throws(() => withKey(undefined, () => sealToken("x")), /TOKEN_ENC_KEY/);
    assert.throws(() => withKey("", () => sealToken("x")), /TOKEN_ENC_KEY/);
  } finally {
    if (prevAuth === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prevAuth;
  }
});

test("clave demasiado corta → error claro", () => {
  assert.throws(() => withKey("corta", () => sealToken("x")), /TOKEN_ENC_KEY/);
});

test("sin TOKEN_ENC_KEY no cae en un AUTH_SECRET válido y largo", () => {
  const prev = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "a".repeat(40);
  try {
    assert.throws(() => withKey(undefined, () => sealToken("x")), /TOKEN_ENC_KEY/);
    assert.throws(() => withKey(undefined, () => openToken("v1:a:b:c")), /TOKEN_ENC_KEY/);
  } finally {
    if (prev === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prev;
  }
});

test("el mínimo es 32 caracteres: 31 falla y 32 sirve", () => {
  assert.throws(() => withKey("x".repeat(31), () => sealToken("x")), /TOKEN_ENC_KEY/);
  assert.equal(withKey("x".repeat(32), () => openToken(sealToken("ok"))), "ok");
});

test("TOKEN_ENC_KEY igual a AUTH_SECRET se rechaza (sin separación de claves)", () => {
  const prev = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = KEY;
  try {
    assert.throws(() => withKey(KEY, () => sealToken("x")), /AUTH_SECRET/);
  } finally {
    if (prev === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prev;
  }
});

test("un token vacío sellado vuelve como cadena vacía, distinta de null", () => {
  withKey(KEY, () => assert.strictEqual(openToken(sealToken("")), ""));
});
