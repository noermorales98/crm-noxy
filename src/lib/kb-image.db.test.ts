import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { copyKbImage, readKbImage, saveKbImage } from "./kb-image-store.ts";
import { purgeKbPage, trashKbPage } from "./kb-trash.ts";

// Mismas condiciones que `kb-trash.db.test.ts`: solo una base local de usar y tirar llamada kbtest.
const url = process.env.KB_TEST_DATABASE_URL ?? "";
const allowed = /^mysql:\/\/[^@]*@127\.0\.0\.1:\d+\/kbtest$/.test(url);
const skip = allowed ? false : "falta KB_TEST_DATABASE_URL (base local kbtest)";
const db = allowed ? new PrismaClient({ datasourceUrl: url }) : (null as unknown as PrismaClient);

const [A, B] = ["img-org-a", "img-org-b"];
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const clean = () => db.organization.deleteMany({ where: { id: { in: [A, B] } } });
before(async () => {
  if (!allowed) return;
  await clean();
  await db.organization.createMany({ data: [{ id: A, name: "A" }, { id: B, name: "B" }] });
  await db.kbPage.createMany({
    data: [
      { id: "img-1", organizationId: A, title: "1", isFolder: false },
      { id: "img-2", organizationId: A, title: "2", isFolder: false },
      { id: "img-f", organizationId: A, title: "f", isFolder: true },
      { id: "img-b", organizationId: B, title: "b", isFolder: false },
    ],
  });
});
after(async () => {
  if (!allowed) return;
  await db.kbPage.deleteMany({ where: { organizationId: { in: [A, B] } } });
  await clean();
  await db.$disconnect();
});

test("una imagen es de su organización y de su página, y se va con ella", { skip }, async () => {
  const saved = await saveKbImage(db, A, "img-1", PNG);
  assert.ok(saved.ok);
  assert.deepEqual(new Uint8Array((await readKbImage(db, A, saved.id))!.content), PNG);
  assert.equal(await readKbImage(db, B, saved.id), null);
  assert.equal(await readKbImage(db, A, saved.id, "img-2"), null);
  // Por el enlace solo se ve mientras esté en el texto: quitarla de la página la quita también del enlace.
  assert.equal(await readKbImage(db, A, saved.id, "img-1"), null);
  await db.kbPage.update({ where: { id: "img-1" }, data: { content: `Hola ![logo](/api/kb/images/${saved.id})` } });
  assert.ok(await readKbImage(db, A, saved.id, "img-1"));

  // No se sube a la página de otro, ni a una carpeta, ni a una que no existe.
  for (const [org, page] of [[B, "img-1"], [A, "img-f"], [A, "nada"]]) assert.deepEqual(await saveKbImage(db, org, page, PNG), { ok: false, reason: "gone" });

  // Copiar: en la misma página es la misma; en otra, una nueva; de otra organización, ninguna.
  assert.equal((await copyKbImage(db, A, "img-1", saved.id))!.id, saved.id);
  const copy = await copyKbImage(db, A, "img-2", saved.id);
  assert.notEqual(copy!.id, saved.id);
  assert.equal(await copyKbImage(db, B, "img-b", saved.id), null);
  assert.equal(await copyKbImage(db, A, "img-f", saved.id), null);

  // En la papelera no se ve; al eliminarla del todo desaparece, y la copia sigue.
  await trashKbPage(db, A, "img-1", false);
  assert.equal(await readKbImage(db, A, saved.id), null);
  assert.equal(await copyKbImage(db, A, "img-2", saved.id), null);
  await purgeKbPage(db, A, "img-1");
  assert.equal(await db.kbImage.count({ where: { id: saved.id } }), 0);
  assert.ok(await readKbImage(db, A, copy!.id));
});
