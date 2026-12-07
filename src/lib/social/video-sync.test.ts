import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { isVideoType, mergeLive, pickManualMatch, stripLive, syncVideo, videoTitle } from "./video-sync.ts";

test("Reels y videos son los tipos de video", () => {
  for (const t of ["REEL", "VIDEO", "reel", "video"]) assert.equal(isVideoType(t), true, t);
  for (const t of ["IMAGE", "CAROUSEL_ALBUM", "POST", "PHOTO", "STORY"]) assert.equal(isVideoType(t), false, t);
});
test("título: primera línea con texto, con tope; sin texto, la fecha de Cancún", () => {
  assert.equal(videoTitle("\n\n  Hola mundo \nsegunda línea", new Date(), "REEL"), "Hola mundo");
  assert.equal(videoTitle("x".repeat(200), new Date(), "REEL").length, 118);
  assert.ok(videoTitle("a".repeat(200), new Date(), "REEL").endsWith("…"));
  assert.equal(videoTitle(null, new Date("2026-11-02T03:00:00Z"), "REEL"), "Reel del 01/11/2026"); // 22:00 del día 1 en Cancún
  assert.equal(videoTitle("   ", new Date("2026-11-02T12:00:00Z"), "VIDEO"), "Video del 02/11/2026");
  assert.equal(videoTitle(null, new Date("2026-11-02T12:00:00Z"), "IMAGE"), "Foto del 02/11/2026");
  assert.equal(videoTitle(null, new Date("2026-11-02T12:00:00Z"), "CAROUSEL_ALBUM"), "Carrusel del 02/11/2026");
  assert.equal(videoTitle(null, new Date("2026-11-02T12:00:00Z"), "STORY"), "Historia del 02/11/2026");
});
const c = (id: string, platform: string, at: string | null) => ({ id, platform, publishedAt: at ? new Date(at) : null });
test("enlaza con el video registrado a mano de la misma red y el mismo día de Cancún", () => {
  const pub = new Date("2026-11-02T16:00:00Z");
  assert.equal(pickManualMatch([c("a", "Instagram", "2026-11-02T10:00:00Z")], "INSTAGRAM", pub), "a");
  assert.equal(pickManualMatch([c("a", " instagram ", "2026-11-02T10:00:00Z")], "INSTAGRAM", pub), "a");
});
test("no enlaza si la red o el día no coinciden, o no hay fecha", () => {
  const pub = new Date("2026-11-02T16:00:00Z");
  assert.equal(pickManualMatch([c("a", "Facebook", "2026-11-02T10:00:00Z")], "INSTAGRAM", pub), null);
  assert.equal(pickManualMatch([c("a", "Instagram", "2026-11-03T16:00:00Z")], "INSTAGRAM", pub), null);
  assert.equal(pickManualMatch([c("a", "Instagram", null)], "INSTAGRAM", pub), null);
});
test("el día se cuenta en Cancún: 02:00 UTC del día 3 sigue siendo el día 2", () => {
  assert.equal(pickManualMatch([c("a", "Instagram", "2026-11-02T20:00:00Z")], "INSTAGRAM", new Date("2026-11-03T02:00:00Z")), "a");
  assert.equal(pickManualMatch([c("a", "Instagram", "2026-11-02T20:00:00Z")], "INSTAGRAM", new Date("2026-11-03T06:00:00Z")), null);
});
test("con dos candidatos el mismo día no se adivina", () => {
  const pub = new Date("2026-11-02T16:00:00Z");
  assert.equal(pickManualMatch([c("a", "Instagram", "2026-11-02T10:00:00Z"), c("b", "Instagram", "2026-11-02T18:00:00Z")], "INSTAGRAM", pub), null);
});
test("números en vivo: mandan los entregados, lo no entregado conserva lo del video, y sin medición queda igual", () => {
  const v = { title: "t", views: 5, reach: null, shares: 2, saves: null, comments: 1 };
  assert.deepEqual(mergeLive(v, { views: 90, reach: 50, shares: null, saves: 0, comments: null }), { title: "t", views: 90, reach: 50, shares: 2, saves: 0, comments: 1 });
  assert.equal(mergeLive(v, null), v);
  assert.equal(mergeLive(v, undefined), v);
});

test("borde de Cancún: 04:59Z y 05:00Z son días distintos; el título también cambia de día a las 05:00Z", () => {
  assert.equal(pickManualMatch([c("a", "Instagram", "2026-11-02T04:59:00Z")], "INSTAGRAM", new Date("2026-11-02T05:00:00Z")), null);
  assert.equal(pickManualMatch([c("a", "Instagram", "2026-11-02T05:00:00Z")], "INSTAGRAM", new Date("2026-11-03T04:59:00Z")), "a");
  assert.equal(videoTitle(null, new Date("2026-11-02T04:59:00Z"), "REEL"), "Reel del 01/11/2026");
  assert.equal(videoTitle(null, new Date("2026-11-02T05:00:00Z"), "REEL"), "Reel del 02/11/2026");
});
test("título: 120 caracteres se quedan enteros, 121 se recortan", () => {
  assert.equal(videoTitle("x".repeat(120), new Date(), "REEL"), "x".repeat(120));
  assert.equal(videoTitle("x".repeat(121), new Date(), "REEL"), `${"x".repeat(117)}…`);
});
test("números en vivo: un 0 de la red pisa lo anterior, un null de la red lo conserva, y no se muta el original", () => {
  const v = { title: "t", views: 5, reach: 0, shares: null, saves: null, comments: null };
  const r = mergeLive(v, { views: 0, reach: null, shares: null, saves: null, comments: null });
  assert.equal(r.views, 0);
  assert.equal(r.reach, 0);
  assert.equal(r.title, "t");
  assert.equal(v.views, 5);
});
test("editar un video enlazado no guarda los números en vivo; uno sin enlace sí", () => {
  const d = { title: "t", hook: "h", views: 9, reach: 8, shares: 7, saves: 6, comments: 5, leadsGenerated: 2 };
  assert.deepEqual(stripLive(d, true), { title: "t", hook: "h", leadsGenerated: 2 });
  assert.equal(stripLive(d, false), d);
});

function fake(o: { linked?: boolean; near?: ManualCandidateLike[]; linkOk?: boolean; item?: string | null; dup?: boolean } = {}) {
  const calls: string[] = [];
  const asked: unknown[] = [];
  const db = {
    isLinked: async () => o.linked ?? false,
    candidates: async (_o: string, clientId: string, from: Date, to: Date) => (asked.push([clientId, to.getTime() - from.getTime()]), o.near ?? []),
    link: async (_o: string, id: string) => (calls.push(`link:${id}`), o.linkOk ?? true),
    contentItemFor: async (_o: string, _c: string, ids: string[]) => (asked.push(ids), o.item ?? null),
    create: async (r: { title: string; platform: string; contentItemId: string | null }) => (calls.push(`create:${r.platform}:${r.contentItemId}:${r.title}`), o.dup ? ("duplicate" as const) : ("created" as const)),
  };
  return { db, calls, asked };
}
type ManualCandidateLike = { id: string; platform: string; publishedAt: Date | null };
const at = new Date("2026-11-02T16:00:00Z");
const it = { externalId: "123_456", mediaType: "REEL", caption: "Hola", publishedAt: at };
const acc = { clientId: "c1", network: "INSTAGRAM" };

test("syncVideo: ya enlazado no hace nada más (idempotente)", async () => {
  const f = fake({ linked: true });
  assert.equal(await syncVideo(f.db, "o1", acc, it, "m1", [at]), "already");
  assert.deepEqual(f.calls, []);
});
test("syncVideo: enlaza el único video manual del día; busca solo en ±2 días y en la marca de la cuenta", async () => {
  const f = fake({ near: [c("v1", "Instagram", "2026-11-02T12:00:00Z")] });
  assert.equal(await syncVideo(f.db, "o1", acc, it, "m1", [at]), "linked");
  assert.deepEqual(f.calls, ["link:v1"]);
  assert.deepEqual(f.asked[0], ["c1", 4 * 86_400_000]);
});
test("syncVideo: con dos publicaciones medidas el mismo día no se adivina el manual y se crea una fila nueva", async () => {
  const f = fake({ near: [c("v1", "Instagram", "2026-11-02T12:00:00Z")] });
  const other = new Date("2026-11-02T20:00:00Z");
  assert.equal(await syncVideo(f.db, "o1", acc, it, "m1", [at, other]), "created");
  assert.deepEqual(f.calls, ["create:Instagram:null:Hola"]);
});
test("syncVideo: si otra pasada ya tomó el manual, igual se crea el video de la publicación", async () => {
  const f = fake({ near: [c("v1", "Instagram", "2026-11-02T12:00:00Z")], linkOk: false });
  assert.equal(await syncVideo(f.db, "o1", acc, it, "m1", [at]), "created");
  assert.deepEqual(f.calls, ["link:v1", "create:Instagram:null:Hola"]);
});
test("syncVideo: sin manual crea el video con la pieza del calendario y busca el id remoto completo y su cola de Facebook", async () => {
  const f = fake({ item: "ci9" });
  assert.equal(await syncVideo(f.db, "o1", { clientId: "c1", network: "FACEBOOK" }, it, "m1", [at]), "created");
  assert.deepEqual(f.calls, ["create:Facebook:ci9:Hola"]);
  assert.deepEqual(f.asked.at(-1), ["123_456", "456"]);
});
test("syncVideo: si dos pasadas crean a la vez, la segunda lo reporta como duplicado sin fallar", async () => {
  assert.equal(await syncVideo(fake({ dup: true }).db, "o1", acc, it, "m1", [at]), "duplicate");
});

test("syncVideo: una foto, un carrusel o una historia crean su fila y nunca se enlazan con un video manual", async () => {
  for (const mediaType of ["IMAGE", "CAROUSEL_ALBUM", "STORY"]) {
    const f = fake({ near: [c("v1", "Instagram", "2026-11-02T10:00:00Z")] });
    assert.equal(await syncVideo(f.db, "o1", acc, { ...it, mediaType }, "m1", [at]), "created", mediaType);
    assert.deepEqual(f.calls, ["create:Instagram:null:Hola"], mediaType);
    assert.deepEqual(f.asked, [["123_456", "456"]], mediaType); // no buscó candidatos manuales, solo la pieza del calendario
  }
});
