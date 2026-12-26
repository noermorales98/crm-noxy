import assert from "node:assert/strict";
import test from "node:test";
import { kbAudience, kbInside, kbIsShared, kbNewExposure, kbSharedThrough, type KbListRow } from "./kb-list.ts";

const row = (id: string, parentId: string | null, isFolder: boolean, extra: Partial<KbListRow> = {}): KbListRow => ({ id, title: id, parentId, isFolder, updatedAt: "2026-12-26T00:00:00Z", ...extra });
const pages = [
  row("pública", null, true, { publicProject: "Web nueva" }),
  row("sub", "pública", true),
  row("dentro", "sub", false),
  row("página", null, false, { publicProject: "Web nueva" }),
  row("hija", "página", false),
  row("enlace", null, true, { isShared: true, sharesChildren: true }),
  row("solo-carpeta", null, true, { isShared: true, sharesChildren: false }),
  row("suelta", null, false),
];
const byId = new Map(pages.map((page) => [page.id, page]));

test("lo que está en una carpeta de un proyecto público se ve desde fuera", () => {
  assert.equal(kbIsShared(byId, "dentro"), true);
  assert.equal(kbIsShared(byId, "página"), true);
  // El proyecto enseña la página, no lo que cuelga de ella.
  assert.equal(kbIsShared(byId, "hija"), false);
  assert.equal(kbIsShared(byId, "suelta"), false);
});

test("meter algo en una carpeta de un proyecto público avisa, y dice por dónde se verá", () => {
  const through = kbNewExposure(byId, "suelta", "sub");
  assert.equal(through?.id, "pública");
  assert.equal(kbAudience(through!), "Quien tenga el enlace del proyecto público «Web nueva»");
  assert.equal(kbAudience(kbSharedThrough(byId, "enlace")[0]), "Quien tenga el enlace de «enlace»");
  assert.equal(kbNewExposure(byId, "suelta", "solo-carpeta"), null);
  assert.equal(kbNewExposure(byId, "dentro", "pública"), null);
});

test("al borrar una carpeta se cuenta lo de dentro a cualquier nivel", () => {
  assert.deepEqual(kbInside(pages, "pública"), { docs: 1, folders: 1, shared: 2, ids: ["sub", "dentro"] });
  assert.equal(kbInside([...pages, row("x", "enlace", false)], "enlace").shared, 1);
  assert.equal(kbInside([...pages, row("x", "solo-carpeta", false), row("z", "solo-carpeta", false, { isShared: true })], "solo-carpeta").shared, 1);
});
