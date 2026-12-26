import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { createKbPage } from "./kb-create.ts";
import { kbExposureReader, trashExposure } from "./kb-exposure.ts";
import { MEETINGS_KEY, previewNoteDoc, saveNoteDoc, withoutImages } from "./kb-meetings.ts";
import { publicProjectPages } from "./kb-public-projects.ts";
import { loadSuggestLibrary } from "./kb-suggest-library.ts";
import { relationTarget } from "./kb-relation-target.ts";
import { KbParentError, claimKbParent, isInside, listKbTrash, purgeExpiredKbPages, purgeKbPage, restoreKbPage, trashKbPage } from "./kb-trash.ts";

// Contra una base MySQL de usar y tirar: KB_TEST_DATABASE_URL="mysql://root@127.0.0.1:PUERTO/kbtest" npm test
// Sin esa variable no se ejecuta. Solo acepta esta máquina y una base llamada kbtest: borra lo que encuentra.
const url = process.env.KB_TEST_DATABASE_URL ?? "";
const allowed = /^mysql:\/\/[^@]*@127\.0\.0\.1:\d+\/kbtest$/.test(url);
const skip = allowed ? false : "falta KB_TEST_DATABASE_URL (base local kbtest)";
const db = allowed ? new PrismaClient({ datasourceUrl: url }) : (null as unknown as PrismaClient);

const A = "org-a";
const B = "org-b";
const add = (id: string, parentId: string | null = null, extra: object = {}) =>
  db.kbPage.create({ data: { id, organizationId: A, title: id, parentId, content: `texto ${id}`, isFolder: false, ...extra } });
const folder = (id: string, parentId: string | null = null, extra: object = {}) => add(id, parentId, { isFolder: true, ...extra });
const live = async (org = A) => (await db.kbPage.findMany({ where: { organizationId: org, deletedAt: null }, orderBy: [{ sortOrder: "asc" }], select: { id: true, parentId: true } })).map((p) => `${p.parentId ?? "·"}/${p.id}`);
const old = (days: number) => new Date(Date.now() - days * 86_400_000);

before(async () => {
  if (!allowed) return;
  await db.organization.deleteMany({});
  await db.organization.createMany({ data: [{ id: A, name: "A" }, { id: B, name: "B" }] });
});
beforeEach(async () => {
  if (!allowed) return;
  await db.kbPage.deleteMany({});
  await db.granolaNote.deleteMany({});
  await db.appointment.deleteMany({});
  await db.client.deleteMany({});
  await db.contact.deleteMany({});
  await db.project.deleteMany({});
});
after(async () => {
  if (allowed) await db.$disconnect();
});

/** x · F(1, S(2)) · y */
async function tree() {
  await add("x", null, { sortOrder: 0 });
  await folder("F", null, { sortOrder: 1 });
  await add("y", null, { sortOrder: 2 });
  await add("1", "F", { sortOrder: 0 });
  await folder("S", "F", { sortOrder: 1 });
  await add("2", "S");
}

test("borrar conservando: lo de dentro ocupa el sitio de la carpeta, en su orden", { skip }, async () => {
  await tree();
  const before = await db.kbPage.findUniqueOrThrow({ where: { id: "1" } });
  assert.deepEqual(await trashKbPage(db, A, "F", false), { count: 1 });
  assert.deepEqual((await live()).filter((p) => p.startsWith("·")), ["·/x", "·/1", "·/S", "·/y"]);
  assert.ok((await live()).includes("S/2"));
  assert.equal((await db.kbPage.findUniqueOrThrow({ where: { id: "1" } })).updatedAt.getTime(), before.updatedAt.getTime());
});

test("borrar conservando una carpeta anidada: sube a la carpeta que la contenía", { skip }, async () => {
  await tree();
  await trashKbPage(db, A, "S", false);
  assert.ok((await live()).includes("F/2"));
});

test("borrar con lo de dentro: se va todo, se apagan los enlaces y vuelve entero con los enlaces apagados", { skip }, async () => {
  await tree();
  await db.kbShare.create({ data: { pageId: "2", organizationId: A, token: "t2", isEnabled: true } as never });
  assert.deepEqual(await trashKbPage(db, A, "F", true), { count: 4 });
  assert.deepEqual(await live(), ["·/x", "·/y"]);
  assert.equal((await db.kbShare.findFirstOrThrow({ where: { pageId: "2" } })).isEnabled, false);
  const { rows } = await listKbTrash(db, A);
  assert.deepEqual(rows.map((r) => [r.id, r.inside]), [["F", 3]]);
  assert.deepEqual(await restoreKbPage(db, A, "F"), { parentId: null });
  assert.deepEqual((await live()).sort(), ["F/1", "F/S", "S/2", "·/F", "·/x", "·/y"].sort());
  assert.equal((await db.kbShare.findFirstOrThrow({ where: { pageId: "2" } })).isEnabled, false);
});

test("lo que se borró antes por su cuenta no vuelve con la carpeta", { skip }, async () => {
  await tree();
  await trashKbPage(db, A, "1", false);
  await trashKbPage(db, A, "F", true);
  await restoreKbPage(db, A, "F");
  assert.ok(!(await live()).includes("F/1"));
  assert.deepEqual((await listKbTrash(db, A)).rows.map((r) => r.id), ["1"]);
  assert.deepEqual(await restoreKbPage(db, A, "1"), { parentId: "F" });
});

test("si su carpeta ya no está, vuelve al inicio", { skip }, async () => {
  await tree();
  await trashKbPage(db, A, "2", false);
  await trashKbPage(db, A, "F", true);
  assert.equal((await listKbTrash(db, A)).rows.find((r) => r.id === "2")?.parent, null);
  assert.deepEqual(await restoreKbPage(db, A, "2"), { parentId: null });
});

test("eliminar del todo solo alcanza a lo que está en la papelera", { skip }, async () => {
  await tree();
  assert.equal(await purgeKbPage(db, A, "x"), 0);
  await trashKbPage(db, A, "F", true);
  assert.equal(await purgeKbPage(db, A, "F"), 4);
  assert.deepEqual(await live(), ["·/x", "·/y"]);
});

test("a los 30 días se elimina, y pasado el plazo ni se ve ni se recupera", { skip }, async () => {
  await add("vieja", null, { deletedAt: old(31), trashRootId: "vieja" });
  await add("reciente", null, { deletedAt: old(29), trashRootId: "reciente" });
  await add("viva");
  assert.deepEqual((await listKbTrash(db, A)).rows.map((r) => r.id), ["reciente"]);
  assert.equal(await restoreKbPage(db, A, "vieja"), null);
  assert.equal(await purgeExpiredKbPages(db), 1);
  assert.equal(await db.kbPage.count(), 2);
});

test("otra organización no borra, no recupera, no elimina y no crea dentro", { skip }, async () => {
  await tree();
  assert.equal(await trashKbPage(db, B, "F", true), null);
  await trashKbPage(db, A, "F", true);
  assert.equal(await restoreKbPage(db, B, "F"), null);
  assert.equal(await purgeKbPage(db, B, "F"), 0);
  assert.deepEqual((await listKbTrash(db, B)).rows, []);
  assert.deepEqual(await createKbPage(db, { organizationId: B, title: "z", parentId: "x" }), { ok: false, reason: "parent-missing" });
  // Ni en una carpeta que está en la papelera.
  assert.deepEqual(await createKbPage(db, { organizationId: A, title: "z", parentId: "F" }), { ok: false, reason: "parent-missing" });
});

test("proyectos públicos: cuenta lo enlazado y vivo, y avisa por la carpeta", { skip }, async () => {
  await tree();
  await db.project.create({ data: { id: "p", name: "Web", organizationId: A, isPublic: true, publicToken: "tok" } as never });
  await db.kbPageRelation.create({ data: { pageId: "F", entityType: "PROJECT", entityId: "p", entityLabel: "Web" } });
  assert.deepEqual([...(await publicProjectPages(db, A))], [["F", "Web"]]);
  assert.match((await kbExposureReader(db, A))("S") ?? "", /proyecto público «Web»/);
  await trashKbPage(db, A, "F", true);
  assert.equal((await publicProjectPages(db, A)).size, 0);
  await db.project.updateMany({ data: { isPublic: false } });
  await restoreKbPage(db, A, "F");
  assert.equal((await publicProjectPages(db, A)).size, 0);
});

test("recuperar avisa si vuelve a verse: por un proyecto que enlaza algo de dentro o por la carpeta a la que vuelve", { skip }, async () => {
  await tree();
  await db.project.create({ data: { id: "p", name: "Web", organizationId: A, isPublic: true, publicToken: "tok" } as never });
  await db.kbPageRelation.create({ data: { pageId: "2", entityType: "PROJECT", entityId: "p", entityLabel: "Web" } });
  await trashKbPage(db, A, "S", true);
  assert.match((await trashExposure(db, A, ["S"])).get("S") ?? "", /proyecto público «Web»/);
  assert.equal((await trashExposure(db, B, ["S"])).size, 0);
  await db.kbPageRelation.deleteMany();
  assert.equal((await trashExposure(db, A, ["S"])).size, 0);
  await db.kbShare.create({ data: { pageId: "F", organizationId: A, token: "tf", isEnabled: true, includeChildren: true } as never });
  assert.ok((await trashExposure(db, A, ["S"])).has("S"));
  // También si vuelve a una página, no a una carpeta, que está en el sitio compartido.
  await add("hija", "1");
  await trashKbPage(db, A, "hija", false);
  assert.ok((await trashExposure(db, A, ["hija"])).has("hija"));
});

test("una carpeta no cabe dentro de sí misma, ni con un ciclo previo", { skip }, async () => {
  await tree();
  assert.equal(await isInside(db, A, "F", "F"), true);
  assert.equal(await isInside(db, A, "S", "F"), true);
  assert.equal(await isInside(db, A, "F", "S"), false);
  await db.kbPage.update({ where: { id: "F" }, data: { parentId: "S" } });
  assert.equal(await isInside(db, A, "x", "F"), false);
});

test("cambiar de carpeta a la vez no deja un ciclo ni cuelga algo de lo borrado", { skip }, async () => {
  const put = (id: string, parentId: string) => db.$transaction(async (tx) => {
    await claimKbParent(tx, A, parentId, id);
    await tx.kbPage.update({ where: { id }, data: { parentId } });
  }, { timeout: 15_000, maxWait: 10_000 });
  for (let round = 0; round < 5; round++) {
    await db.kbPage.deleteMany({});
    await folder("P");
    await folder("Q");
    const both = await Promise.allSettled([put("P", "Q"), put("Q", "P")]);
    assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
    assert.ok(both.some((r) => r.status === "rejected" && r.reason instanceof KbParentError && r.reason.status === 400));
  }
  await add("suelta");
  await folder("ida", null, { deletedAt: new Date(), trashRootId: "ida" });
  await db.kbPage.create({ data: { id: "ajena", organizationId: B, title: "ajena", isFolder: true } });
  for (const target of ["ida", "ajena"]) await assert.rejects(put("suelta", target), (e) => e instanceof KbParentError && e.status === 404);
});

test("relacionar: solo con fichas propias, y avisa si el proyecto es público", { skip }, async () => {
  await add("doc");
  await db.project.create({ data: { id: "pub", organizationId: A, name: "Web", isPublic: true, publicToken: "t1" } });
  await db.project.create({ data: { id: "priv", organizationId: A, name: "Interno" } });
  await db.project.create({ data: { id: "otro", organizationId: B, name: "Ajeno", isPublic: true, publicToken: "t2" } });
  const at = (type: string, id: string) => relationTarget(db, A, "doc", type, id);
  assert.match((await at("PROJECT", "pub"))!.audience!, /proyecto público «Web»/);
  assert.deepEqual(await at("PROJECT", "priv"), { audience: null });
  assert.equal(await at("PROJECT", "otro"), null);
  assert.equal(await at("INVENTADO", "pub"), null);
  await db.client.create({ data: { id: "cl", organizationId: B, name: "Ajeno", monthlyFee: 0, startDate: new Date() } });
  assert.equal(await at("CLIENT", "cl"), null);
  await db.kbPageRelation.create({ data: { pageId: "doc", entityType: "PROJECT", entityId: "pub", entityLabel: "Web" } });
  assert.deepEqual(await at("PROJECT", "pub"), { audience: null });
});

test("las imágenes de una nota quedan como enlaces", () => {
  assert.equal(withoutImages("a ![Foto](https://x.y/p.png) ![](https://x.y/q.png) [b](c)"), "a [Foto](https://x.y/p.png) [Imagen](https://x.y/q.png) [b](c)");
  for (const trick of ["!![a](https://x.y/p.png)", "![![a](https://x.y/q.png)](https://x.y/p.png)", "![a][r]"]) assert.ok(!withoutImages(trick).includes("!["), trick);
});

test("borrar conservando también apaga el enlace, y sigue apagado al recuperar", { skip }, async () => {
  await tree();
  await db.kbShare.create({ data: { pageId: "F", organizationId: A, token: "tf", isEnabled: true } as never });
  await trashKbPage(db, A, "F", false);
  await restoreKbPage(db, A, "F");
  assert.equal((await db.kbShare.findFirstOrThrow({ where: { pageId: "F" } })).isEnabled, false);
});

test("algo de dentro de lo borrado no se recupera suelto", { skip }, async () => {
  await tree();
  await trashKbPage(db, A, "F", true);
  assert.equal(await restoreKbPage(db, A, "1"), null);
  await restoreKbPage(db, A, "F");
  assert.ok((await live()).includes("F/1"));
});

test("una carpeta con más de 500 páginas se va entera", { skip }, async () => {
  await folder("F");
  await db.kbPage.createMany({ data: Array.from({ length: 501 }, (_, i) => ({ id: `m${i}`, organizationId: A, title: "m", parentId: "F" })) });
  assert.deepEqual(await trashKbPage(db, A, "F", true), { count: 502 });
  assert.deepEqual(await live(), []);
});

test("una carpeta «Reuniones» que ya existía se adopta, y se sigue usando al renombrarla", { skip }, async () => {
  await folder("mía", null, { title: "Reuniones" });
  await meeting("n", "Hola ![](https://x.y/p.png)");
  await saveNoteDoc(db, A, "n");
  await db.kbPage.update({ where: { id: "mía" }, data: { title: "Actas" } });
  await meeting("n2");
  await saveNoteDoc(db, A, "n2");
  const docs = await db.kbPage.findMany({ where: { isFolder: false } });
  assert.deepEqual(docs.map((d) => d.parentId), ["mía", "mía"]);
  assert.equal(docs.find((d) => d.sourceNoteId === "n")?.content, "Hola [Imagen](https://x.y/p.png)");
});

test("un cliente ligado solo por la empresa del contacto también se relaciona", { skip }, async () => {
  await meeting("n");
  await db.company.create({ data: { id: "e", organizationId: A, name: "Empresa" } as never });
  await db.contact.update({ where: { id: "k" }, data: { companyId: "e" } });
  await db.client.create({ data: { id: "c", organizationId: A, name: "Por empresa", monthlyFee: 0, startDate: new Date(), companyId: "e" } as never });
  assert.equal((await previewNoteDoc(db, A, "n"))?.client, "Por empresa");
  await db.client.deleteMany({});
  await db.company.deleteMany({});
});

test("la sugerencia no lee la papelera ni otra organización", { skip }, async () => {
  await tree();
  await db.kbPage.create({ data: { id: "ajena", organizationId: B, title: "ajena", isFolder: true } });
  await trashKbPage(db, A, "S", true);
  const library = await loadSuggestLibrary(db, A);
  assert.deepEqual(library.folders.map((f) => f.id), ["F"]);
  assert.deepEqual(library.docs.map((d) => [d.id, d.excerpt]), [["1", "texto 1"]]);
});

async function meeting(id: string, summary: string | null = "## Acuerdos\n- Tres videos") {
  await db.contact.upsert({ where: { id: "k" }, update: {}, create: { id: "k", organizationId: A, firstName: "Ana" } as never });
  await db.appointment.upsert({
    where: { id: "cita" },
    update: {},
    create: { id: "cita", organizationId: A, startTime: new Date("2026-01-12T18:00:00Z"), endTime: new Date("2026-01-12T19:00:00Z"), guestName: "Ana", guestEmail: "", contactId: "k" } as never,
  });
  await db.granolaNote.create({ data: { id, organizationId: A, granolaId: id, title: "Revisión", summary, privateNotes: "SECRETO", appointmentId: "cita" } });
}
const client = (id: string) => db.client.create({ data: { id, name: `Cliente ${id}`, monthlyFee: 0, startDate: new Date(), organizationId: A, contactId: "k" } });

test("guardar una reunión: copia sin privadas, con cita y cliente, y una sola vez aunque se pida a la vez", { skip }, async () => {
  await meeting("n");
  await client("c");
  assert.deepEqual(await previewNoteDoc(db, A, "n"), { doc: { state: "none" }, empty: false, folder: null, client: "Cliente c" });
  const saved = await Promise.all([saveNoteDoc(db, A, "n"), saveNoteDoc(db, A, "n"), saveNoteDoc(db, A, "n")]);
  assert.equal(new Set(saved.map((s) => s.ok && s.pageId)).size, 1);
  assert.equal(saved.filter((s) => s.ok && s.created).length, 1);
  const pages = await db.kbPage.findMany({ include: { relations: true, parent: true } });
  assert.equal(pages.length, 2);
  const doc = pages.find((p) => !p.isFolder)!;
  assert.equal(doc.parent?.systemKey, MEETINGS_KEY);
  assert.equal(doc.parent?.title, "Reuniones");
  assert.equal(doc.sourceAppointmentId, "cita");
  assert.match(doc.title, /^Revisión · 12 ene 2026$/);
  assert.deepEqual(doc.relations.map((r) => [r.entityType, r.entityId]), [["CLIENT", "c"]]);
  assert.ok(!JSON.stringify(pages).includes("SECRETO"));
});

test("con dos clientes posibles no se relaciona con ninguno", { skip }, async () => {
  await meeting("n");
  await client("c");
  await client("d");
  await saveNoteDoc(db, A, "n");
  assert.equal(await db.kbPageRelation.count(), 0);
});

test("la carpeta se sigue usando si se renombra o se mueve; en la papelera, se hace otra", { skip }, async () => {
  await meeting("n1");
  await meeting("n2");
  await meeting("n3");
  await saveNoteDoc(db, A, "n1");
  await folder("otra");
  await db.kbPage.updateMany({ where: { systemKey: MEETINGS_KEY }, data: { title: "Juntas", parentId: "otra" } });
  await saveNoteDoc(db, A, "n2");
  const [first] = await db.kbPage.findMany({ where: { systemKey: MEETINGS_KEY } });
  assert.equal(await db.kbPage.count({ where: { parentId: first.id } }), 2);
  await trashKbPage(db, A, first.id, true);
  const state = (await previewNoteDoc(db, A, "n1"))!.doc;
  assert.deepEqual(state, { state: "trashed", rootId: first.id, rootTitle: "Juntas" });
  assert.deepEqual(await saveNoteDoc(db, A, "n1"), { ok: false, reason: "trashed" });
  await saveNoteDoc(db, A, "n3");
  assert.equal(await db.kbPage.count({ where: { systemKey: MEETINGS_KEY, deletedAt: null } }), 1);
  // Al recuperar la primera hay dos: se sigue usando la más antigua.
  await restoreKbPage(db, A, first.id);
  assert.deepEqual((await previewNoteDoc(db, A, "n1"))!.doc.state, "saved");
  assert.equal((await previewNoteDoc(db, A, "n3"))!.folder?.id, first.id);
});

test("una nota vacía, sin cita o ajena no se guarda; una caducada se puede volver a guardar", { skip }, async () => {
  await meeting("vacía", "  ");
  await meeting("n");
  assert.deepEqual(await saveNoteDoc(db, A, "vacía"), { ok: false, reason: "empty" });
  assert.deepEqual(await saveNoteDoc(db, B, "n"), { ok: false, reason: "missing" });
  const saved = await saveNoteDoc(db, A, "n");
  assert.ok(saved.ok);
  await db.kbPage.update({ where: { id: saved.pageId }, data: { deletedAt: old(40), trashRootId: saved.pageId } });
  const again = await saveNoteDoc(db, A, "n");
  assert.ok(again.ok && again.created);
  await db.granolaNote.update({ where: { id: "n" }, data: { appointmentId: null } });
  assert.equal(await previewNoteDoc(db, A, "n"), null);
});
