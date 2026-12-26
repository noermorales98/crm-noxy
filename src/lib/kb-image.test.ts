import assert from "node:assert/strict";
import { test } from "node:test";
import { KB_IMAGE_MAX_BYTES, checkKbImage, kbImageId, kbImagePath, kbImageSrc } from "./kb-image.ts";
import { copyKbImage, kbImageResponse, readKbImage, saveKbImage } from "./kb-image-store.ts";

const bytes = (...head: (number | string)[]) => new Uint8Array([...head.flatMap((h) => (typeof h === "string" ? [...Buffer.from(h, "latin1")] : [h])), 1, 2, 3, 4, 5, 6, 7, 8]);
const PNG = bytes(0x89, "PNG\r\n", 0x1a, "\n");
const ID = "3f2b8c1a-9d4e-4f6a-8b7c-0a1b2c3d4e5f";

test("el tipo sale del contenido, no del nombre", () => {
  assert.deepEqual(checkKbImage(PNG), { ok: true, contentType: "image/png" });
  assert.deepEqual(checkKbImage(bytes(0xff, 0xd8, 0xff, 0xe0)), { ok: true, contentType: "image/jpeg" });
  assert.deepEqual(checkKbImage(bytes("GIF89a")), { ok: true, contentType: "image/gif" });
  assert.deepEqual(checkKbImage(bytes("RIFF", 1, 2, 3, 4, "WEBP")), { ok: true, contentType: "image/webp" });
  for (const bad of ["<svg xmlns='http://www.w3.org/2000/svg' onload='x'>", "<html><script>", "%PDF-1.7", "RIFF1234WAVE", "GIF87b"]) {
    assert.deepEqual(checkKbImage(bytes(bad)), { ok: false, reason: "type" }, bad);
  }
});
test("tope de 4 MB justo y archivo vacío", () => {
  const sized = (size: number) => {
    const file = new Uint8Array(size);
    file.set(PNG);
    return file;
  };
  assert.equal(checkKbImage(sized(KB_IMAGE_MAX_BYTES)).ok, true);
  assert.deepEqual(checkKbImage(sized(KB_IMAGE_MAX_BYTES + 1)), { ok: false, reason: "big" });
  assert.deepEqual(checkKbImage(new Uint8Array(0)), { ok: false, reason: "empty" });
});
test("por un enlace, la imagen se pide a la ruta de ese enlace; las de fuera no cambian", () => {
  const base = "/api/public/kb/share/t/pages/p/images";
  assert.equal(kbImageSrc(kbImagePath(ID), base), `${base}/${ID}`);
  assert.equal(kbImageSrc(kbImagePath(ID)), kbImagePath(ID));
  assert.equal(kbImageSrc("https://noxy.mx/a.png", base), "https://noxy.mx/a.png");
  for (const odd of [`/api/kb/images/${ID}/../../x`, `https://otro.mx/api/kb/images/${ID}`, "/api/kb/images/1"]) assert.equal(kbImageId(odd), null);
});
test("la respuesta no se puede leer como página ni reutilizar sin preguntar", async () => {
  const image = { id: ID, contentType: "image/png", content: PNG };
  const ask = (headers = {}) => new Request("http://x", { headers });
  const ok = kbImageResponse(image, ask());
  assert.equal(ok.headers.get("x-content-type-options"), "nosniff");
  assert.equal(ok.headers.get("cache-control"), "private, no-cache");
  assert.equal(ok.headers.get("content-type"), "image/png");
  assert.equal(ok.headers.get("content-security-policy"), "default-src 'none'");
  assert.deepEqual(new Uint8Array(await ok.arrayBuffer()), PNG);
  assert.equal(kbImageResponse(image, ask({ "if-none-match": `"${ID}"` })).status, 304);
  assert.equal(kbImageResponse(null, ask({ "if-none-match": `"${ID}"` })).status, 404);
});
test("leer siempre pide la organización y que la página no esté en la papelera; por un enlace, también la página", async () => {
  const seen: unknown[] = [];
  const db = { kbImage: { findFirst: async (args: { where: unknown }) => (seen.push(args.where), null) } } as never;
  await readKbImage(db, "org", ID);
  await readKbImage(db, "org", ID, "pagina");
  assert.deepEqual(seen, [
    { id: ID, organizationId: "org", page: { deletedAt: null } },
    { id: ID, organizationId: "org", pageId: "pagina", page: { deletedAt: null, content: { contains: kbImagePath(ID) } } },
  ]);
});
test("guardar y copiar no cruzan de una organización a otra", async () => {
  type Row = { id: string; organizationId: string; pageId: string; contentType: string; size: number; content: Uint8Array };
  const pages = [{ id: "a", organizationId: "A" }, { id: "a2", organizationId: "A" }, { id: "b", organizationId: "B" }];
  const rows: Row[] = [{ id: ID, organizationId: "A", pageId: "a", contentType: "image/png", size: PNG.length, content: PNG }];
  const is = (row: object, where: Record<string, unknown>) => ["id", "organizationId", "pageId"].every((name) => where[name] === undefined || where[name] === (row as Record<string, unknown>)[name]);
  const db = {
    kbPage: { count: async ({ where }: { where: Record<string, unknown> }) => pages.filter((page) => is(page, where)).length },
    kbImage: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => rows.find((row) => is(row, where)) ?? null,
      create: async ({ data }: { data: Omit<Row, "id"> }) => (rows.push({ id: `n${rows.length}`, ...data }), rows.at(-1)),
    },
  } as never;
  assert.equal(await copyKbImage(db, "B", "b", ID), null);
  assert.equal(await copyKbImage(db, "A", "b", ID), null);
  assert.deepEqual(await saveKbImage(db, "B", "a", PNG), { ok: false, reason: "gone" });
  assert.equal(rows.length, 1);
  assert.deepEqual(await copyKbImage(db, "A", "a", ID), { id: ID });
  await copyKbImage(db, "A", "a2", ID);
  assert.deepEqual([rows[1].organizationId, rows[1].pageId], ["A", "a2"]);
});
