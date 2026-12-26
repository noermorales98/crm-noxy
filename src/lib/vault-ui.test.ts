import assert from "node:assert/strict";
import test from "node:test";
import { changedFields, losesMoreThanSeen, matchesText, plural, vaultErrorText, vaultHref, vaultRequest } from "./vault-ui.ts";

test("la búsqueda ignora tildes y mayúsculas", () => {
  assert.ok(matchesText("clinica", "Clínica Demo"));
  assert.ok(matchesText("", "lo que sea"));
  assert.ok(matchesText("demo", null, undefined, "Demo"));
  assert.ok(!matchesText("otra", "Clínica Demo", null));
});

test("una dirección sin https se abre fuera del CRM y lo que no es web no se enlaza", () => {
  assert.equal(vaultHref("demo.test/correo"), "https://demo.test/correo");
  assert.equal(vaultHref("panel.demo.test:2083"), "https://panel.demo.test:2083");
  assert.equal(vaultHref("192.0.2.10:2083"), "https://192.0.2.10:2083");
  assert.equal(vaultHref("https://demo.test/@usuario"), "https://demo.test/@usuario");
  assert.equal(vaultHref("demo.test/@usuario"), "https://demo.test/@usuario");
  assert.equal(vaultHref("http://demo.test"), "http://demo.test");
  assert.equal(vaultHref("//demo.test/a"), "https://demo.test/a");
  for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "ftp://demo.test", "@usuario", "@noxy.demo", "ana@empresa.test", "3312345678", "+52 33 1234 5678", "dos palabras", "", null]) {
    assert.equal(vaultHref(bad), null, String(bad));
  }
});

test("editar manda solo lo que cambió: una contraseña ilegible no se vacía", () => {
  const before = { label: "Hosting", password: "", notes: "", url: "" };
  assert.deepEqual(changedFields(before, { ...before, url: "demo.test" }), { url: "demo.test" });
  assert.deepEqual(changedFields(before, { ...before }), {});
  assert.deepEqual(changedFields({ password: "x" }, { password: "" }), { password: "" });
});

test("borrar vuelve a preguntar si se perdería más de lo que se veía", () => {
  assert.equal(losesMoreThanSeen({ entries: "3", payments: "0" }, { entries: 3, payments: 1 }), true);
  assert.equal(losesMoreThanSeen({ entries: null, payments: null }, { entries: 1, payments: 0 }), true);
  assert.equal(losesMoreThanSeen({ entries: "3", payments: "2" }, { entries: 3, payments: 2 }), false);
  assert.equal(losesMoreThanSeen({ entries: "3", payments: "2" }, { entries: 2, payments: 2 }), false);
  assert.equal(losesMoreThanSeen({ entries: null, payments: null }, { entries: 0, payments: 0 }), false);
});

test("los recuentos concuerdan", () => {
  assert.equal(plural(1, "acceso", "accesos"), "1 acceso");
  assert.equal(plural(0, "acceso", "accesos"), "0 accesos");
});

test("los fallos dicen qué pasó, sin «Error interno»", () => {
  assert.match(vaultErrorText("guardar", 500, "Error interno"), /^No se pudo guardar\. Inténtalo/);
  assert.match(vaultErrorText("guardar", 0), /conexión/);
  assert.equal(vaultErrorText("guardar", 400, "Escribe un nombre."), "Escribe un nombre.");
});

test("la petición nunca lanza", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new TypeError("sin red"); };
    assert.equal((await vaultRequest("cargar", "/x")).ok, false);
    globalThis.fetch = async () => new Response("<html>", { status: 502 });
    const broken = await vaultRequest("cargar", "/x");
    assert.ok(!broken.ok && broken.status === 502);
    globalThis.fetch = async () => Response.json([1]);
    assert.deepEqual(await vaultRequest("cargar", "/x"), { ok: true, data: [1] });
  } finally {
    globalThis.fetch = original;
  }
});
