import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { isVideoType, mergeLive, pickManualMatch, videoTitle } from "./video-sync.ts";

test("solo Reels y videos entran a Videos registrados", () => {
  for (const t of ["REEL", "VIDEO", "reel", "video"]) assert.equal(isVideoType(t), true, t);
  for (const t of ["IMAGE", "CAROUSEL_ALBUM", "POST", "PHOTO", "STORY"]) assert.equal(isVideoType(t), false, t);
});
test("título: primera línea con texto, con tope; sin texto, la fecha de Cancún", () => {
  assert.equal(videoTitle("\n\n  Hola mundo \nsegunda línea", new Date(), "REEL"), "Hola mundo");
  assert.equal(videoTitle("x".repeat(200), new Date(), "REEL").length, 118);
  assert.ok(videoTitle("a".repeat(200), new Date(), "REEL").endsWith("…"));
  assert.equal(videoTitle(null, new Date("2026-11-02T03:00:00Z"), "REEL"), "Reel del 01/11/2026"); // 22:00 del día 1 en Cancún
  assert.equal(videoTitle("   ", new Date("2026-11-02T12:00:00Z"), "VIDEO"), "Video del 02/11/2026");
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
