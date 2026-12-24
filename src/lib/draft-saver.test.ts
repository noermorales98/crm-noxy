import { test } from "node:test";
import assert from "node:assert/strict";
import { createDraftSaver, type DraftSnapshot } from "./draft-saver.ts";

type Snap = DraftSnapshot<string>;
const blank: Snap = { to: "", cc: "", subject: "", bodyHtml: "", companyId: "c1", files: [] };

function setup(start: Snap = blank, existingId: string | null = null, options: { fail?: boolean; missing?: boolean } = {}) {
  const log: string[] = [];
  const gates: Array<() => void> = [];
  const state = { hold: false, ...options };
  const wait = () => (state.hold ? new Promise<void>((resolve) => gates.push(resolve)) : Promise.resolve());
  const saver = createDraftSaver<string>(start, existingId, {
    create: async (s) => { log.push(`create:${s.bodyHtml}:${s.files.length}`); await wait(); if (state.fail) throw new Error("red"); return "d1"; },
    update: async (id, s, withFiles) => { log.push(`update:${id}:${s.bodyHtml}:${withFiles}`); await wait(); if (state.fail) throw new Error("red"); return !state.missing; },
    remove: async (id) => { log.push(`remove:${id}`); },
  });
  return { saver, log, state, release: () => gates.splice(0).forEach((open) => open()) };
}
const tick = () => new Promise((resolve) => setTimeout(resolve));

test("guardado: sin escribir nada no se crea ningún borrador", async () => {
  const { saver, log } = setup();
  await saver.save();
  assert.equal(await saver.finish(), "untouched");
  assert.deepEqual(log, []);
});

test("guardado: dos seguidos mientras el primero tarda crean un solo borrador", async () => {
  const { saver, log, state, release } = setup();
  state.hold = true;
  saver.update({ ...blank, bodyHtml: "a" });
  const first = saver.save();
  await tick();
  saver.update({ ...blank, bodyHtml: "ab" });
  const second = saver.save();
  state.hold = false;
  release();
  await Promise.all([first, second]);
  assert.deepEqual(log, ["create:a:0", "update:d1:ab:false"]);
});

test("guardado: enviar espera al guardado en curso y conoce su borrador; después no se guarda más", async () => {
  const { saver, log, state, release } = setup();
  state.hold = true;
  saver.update({ ...blank, bodyHtml: "a" });
  void saver.save();
  await tick();
  const paused = saver.pause();
  state.hold = false;
  release();
  assert.equal(await paused, "d1");
  saver.update({ ...blank, bodyHtml: "tarde" });
  await saver.save();
  assert.deepEqual(log, ["create:a:0"]);
  // Si el envío falla, se vuelve a guardar.
  saver.resume();
  await saver.save();
  assert.equal(log.at(-1), "update:d1:tarde:false");
});

test("guardado: descartar borra el que se creó solo y restaura el que ya existía", async () => {
  const fresh = setup();
  fresh.saver.update({ ...blank, bodyHtml: "a" });
  await fresh.saver.save();
  assert.equal(await fresh.saver.discard(), true);
  assert.equal(fresh.log.at(-1), "remove:d1");

  const old = setup({ ...blank, bodyHtml: "original" }, "viejo");
  old.saver.update({ ...blank, bodyHtml: "cambiado" });
  await old.saver.save();
  await old.saver.discard();
  assert.deepEqual(old.log, ["update:viejo:cambiado:false", "update:viejo:original:false"]);
});

test("guardado: un fallo no se da por guardado y cerrar lo avisa", async () => {
  const { saver, state } = setup(blank, null, { fail: true });
  saver.update({ ...blank, bodyHtml: "a" });
  assert.equal(await saver.finish(), "failed");
  assert.equal(saver.needsSave(), true);
  state.fail = false;
  assert.equal(await saver.finish(), "saved");
});

test("guardado: sin cuenta o con adjuntos a medio cargar no se guarda ni se pierde en silencio", async () => {
  const noAccount = setup({ ...blank, companyId: "" });
  noAccount.saver.update({ ...blank, companyId: "", bodyHtml: "a" });
  assert.equal(await noAccount.saver.finish(), "failed");

  const loading = setup();
  loading.saver.setLoadingFiles(true);
  loading.saver.update({ ...blank, bodyHtml: "a" });
  assert.equal(await loading.saver.finish(), "failed");
  loading.saver.filesLoaded(["f"]);
  assert.equal(await loading.saver.finish(), "saved");
  assert.deepEqual(loading.log, ["create:a:1"]);
});

test("guardado: los adjuntos solo viajan cuando cambian, y un borrador borrado en otro sitio se vuelve a crear", async () => {
  const { saver, log } = setup({ ...blank, files: ["f"] }, "viejo", { missing: true });
  saver.update({ ...blank, bodyHtml: "a", files: ["f"] });
  await saver.save();
  assert.deepEqual(log, ["update:viejo:a:false", "create:a:1"]);
});

test("guardado: escribir y borrarlo todo no deja un borrador vacío", async () => {
  const { saver, log } = setup();
  saver.update({ ...blank, bodyHtml: "a" });
  await saver.save();
  saver.update(blank);
  assert.equal(await saver.finish(), "untouched");
  assert.equal(log.at(-1), "remove:d1");
});
