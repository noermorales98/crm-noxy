import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { signState, verifyState } from "./oauth-state.ts";

const KEY = "s".repeat(48);
const NOW = new Date("2026-12-10T12:00:00Z");
const P = { orgId: "org1", userId: "u1", clientId: "c1" };
function withKey<T>(v: string | undefined, fn: () => T): T {
  const prev = process.env.TOKEN_ENC_KEY;
  if (v === undefined) delete process.env.TOKEN_ENC_KEY;
  else process.env.TOKEN_ENC_KEY = v;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.TOKEN_ENC_KEY;
    else process.env.TOKEN_ENC_KEY = prev;
  }
}
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);

test("ida y vuelta: devuelve organización, usuario y cliente", () => {
  withKey(KEY, () => {
    const st = signState(P, "nonce-1", NOW);
    assert.deepEqual(verifyState(st, "nonce-1", min(1)), P);
  });
});

test("nonce de la cookie distinto → rechazado", () => {
  withKey(KEY, () => assert.equal(verifyState(signState(P, "nonce-1", NOW), "nonce-2", min(1)), null));
});

test("vencido a los 10 minutos; justo a 10 aún vale", () => {
  withKey(KEY, () => {
    const st = signState(P, "n", NOW);
    assert.deepEqual(verifyState(st, "n", min(10)), P);
    assert.equal(verifyState(st, "n", new Date(min(10).getTime() + 1)), null);
  });
});

test("un estado fechado en el futuro lejano se rechaza", () => {
  withKey(KEY, () => assert.equal(verifyState(signState(P, "n", min(30)), "n", NOW), null));
});

test("firma mala, carga alterada o formato inválido → null", () => {
  withKey(KEY, () => {
    const st = signState(P, "n", NOW);
    const [body, sig] = st.split(".");
    assert.equal(verifyState(`${body}.${sig.slice(0, -2)}AA`, "n", min(1)), null);
    const forged = Buffer.from(JSON.stringify({ ...P, orgId: "orgX", nonce: "n", iat: NOW.getTime() })).toString("base64url");
    assert.equal(verifyState(`${forged}.${sig}`, "n", min(1)), null);
    for (const bad of ["", "x", "a.b.c", "....", "%%%.%%%"]) assert.equal(verifyState(bad, "n", min(1)), null, bad);
  });
});

test("firmado con otra clave → rechazado", () => {
  const st = withKey(KEY, () => signState(P, "n", NOW));
  assert.equal(withKey("z".repeat(48), () => verifyState(st, "n", min(1))), null);
});

test("sin TOKEN_ENC_KEY → error claro al firmar", () => {
  assert.throws(() => withKey(undefined, () => signState(P, "n", NOW)), /TOKEN_ENC_KEY/);
});
