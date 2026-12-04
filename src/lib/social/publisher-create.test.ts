import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { Publisher } from "./publisher.ts";

// Crear una publicación con varios archivos, tipo (Publicación/Reel/Historia/Video) y vínculo con una pieza del calendario (T112).
const NOW = new Date("2026-12-10T12:00:00Z");
const MB = 1024 * 1024;
type Info = { contentType: string; bytes: number; width: number | null; height: number | null; durationSec?: number | null };
const JPG: Info = { contentType: "image/jpeg", bytes: 2 * MB, width: 1080, height: 1080 };
const PNG: Info = { contentType: "image/png", bytes: 2 * MB, width: 1080, height: 1080 };
const MP4: Info = { contentType: "video/mp4", bytes: 40 * MB, width: 1080, height: 1920, durationSec: 30 };

function setup(media: Record<string, Info | null>, networks: string[] | null = ["INSTAGRAM"]) {
  const created: Record<string, unknown>[] = [];
  const db = {
    async mediaInfo(_o: string, _c: string, id: string) { return media[id] ?? null; },
    async accountNetworks() { return networks; },
    async createPost(i: Record<string, unknown>) { created.push(i); return i.contentItemId === "ajena" ? { ok: false as const } : { ok: true as const, postId: "p1" }; },
  };
  const pub = new Publisher({ db: db as never, provider: {} as never, storage: {} as never, quota: { async release() {} }, audit: async () => {}, now: () => NOW });
  const create = (over: Record<string, unknown> = {}) => pub.create({ orgId: "o1", clientId: "c1", userId: "u1", caption: "Hola", accounts: [{ accountId: "ig" }], ...over } as never);
  return { create, created };
}

test("un carrusel de 3 imágenes se crea con los archivos en el orden elegido", async () => {
  const { create, created } = setup({ a: JPG, b: JPG, c: JPG });
  const r = await create({ mediaIds: ["c", "a", "b"] });
  assert.equal(r.status, 200);
  assert.deepEqual(created[0].mediaIds, ["c", "a", "b"]);
  assert.equal(created[0].kind, "POST");
});

test("un carrusel con una imagen que no cumple se rechaza señalando cuál, sin crear nada", async () => {
  const { create, created } = setup({ a: JPG, b: JPG, c: PNG });
  const r = await create({ mediaIds: ["a", "b", "c"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { fileIndex: number }).fileIndex, 2);
  assert.match((r.body as { message: string }).message, /Imagen 3/);
  assert.equal(created.length, 0);
});

test("más de 10 archivos, archivos repetidos o ninguno → 422", async () => {
  const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`m${i}`, JPG]));
  const { create, created } = setup({ ...many, a: JPG });
  assert.equal((await create({ mediaIds: Object.keys(many) })).status, 422);
  assert.equal((await create({ mediaIds: ["a", "a"] })).status, 422);
  assert.equal((await create({})).status, 422);
  assert.equal((await create({ mediaIds: [] })).status, 422);
  assert.equal(created.length, 0);
});

test("un archivo que no existe, no es de la organización o ya está en otra publicación → 404", async () => {
  const { create, created } = setup({ a: JPG, b: null });
  assert.equal((await create({ mediaIds: ["a", "b"] })).status, 404);
  assert.equal(created.length, 0);
});

test("la forma antigua (un solo mediaId) sigue funcionando como una publicación de imagen", async () => {
  const { create, created } = setup({ a: JPG });
  assert.equal((await create({ mediaId: "a" })).status, 200);
  assert.deepEqual(created[0].mediaIds, ["a"]);
});

test("un Reel con un video se crea con su tipo; un Reel con una imagen o con dos videos se rechaza", async () => {
  const { create, created } = setup({ v: MP4, w: MP4, a: JPG });
  assert.equal((await create({ kind: "REEL", mediaIds: ["v"] })).status, 200);
  assert.equal(created[0].kind, "REEL");
  assert.equal((await create({ kind: "REEL", mediaIds: ["a"] })).status, 422);
  assert.equal((await create({ kind: "REEL", mediaIds: ["v", "w"] })).status, 422);
  assert.equal(created.length, 1);
});

test("una historia con una imagen JPEG se crea; con PNG en Instagram se rechaza", async () => {
  const { create } = setup({ a: JPG, p: PNG });
  assert.equal((await create({ kind: "STORY", mediaIds: ["a"] })).status, 200);
  assert.equal((await create({ kind: "STORY", mediaIds: ["p"] })).status, 422);
});

test("un video demasiado largo para la red elegida se rechaza al crear aunque se haya subido", async () => {
  const { create } = setup({ v: { ...MP4, durationSec: 20 * 60 } });
  const r = await create({ kind: "REEL", mediaIds: ["v"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "duration");
});

test("el vínculo con la pieza del calendario viaja a la base; si la pieza no es de la organización → 404", async () => {
  const { create, created } = setup({ a: JPG });
  assert.equal((await create({ mediaId: "a", contentItemId: "pieza1" })).status, 200);
  assert.equal(created[0].contentItemId, "pieza1");
  assert.equal((await create({ mediaId: "a", contentItemId: "ajena" })).status, 404);
});

test("la fecha programada se valida igual que antes", async () => {
  const { create, created } = setup({ a: JPG });
  assert.equal((await create({ mediaId: "a", scheduledAt: new Date(NOW.getTime() - 1000) })).status, 422);
  assert.equal(created.length, 0);
});
