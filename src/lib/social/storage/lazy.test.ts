import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node runner requires an explicit extension.
import { lazyStorage } from "./lazy.ts";

test("no construye el almacenamiento hasta que se usa", async () => {
  let built = 0;
  const s = lazyStorage(() => { built++; return { delete: async () => {}, list: async () => [], head: async () => null, getRange: async () => Buffer.alloc(0), presignPut: async () => ({ url: "u", headers: {} }) }; });
  assert.equal(built, 0);
  await s.delete("k");
  await s.list("p");
  assert.equal(built, 1, "se construye una sola vez");
});

test("si falta configuración, el error aparece al usarlo, no al crearlo", async () => {
  const s = lazyStorage(() => { throw new Error("Falta configurar"); });
  await assert.rejects(() => s.delete("k"), /Falta configurar/);
});
