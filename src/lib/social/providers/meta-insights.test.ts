import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetaInsights } from "./meta-insights.ts";

type Reply = { status: number; json: unknown } | Error;
function setup(script: (url: string, n: number) => Reply) {
  const urls: string[] = [];
  const m = new MetaInsights({
    graphVersion: "v21.0",
    get: async (url: string) => {
      urls.push(url);
      const r = script(url, urls.length);
      if (r instanceof Error) throw r;
      return r;
    },
  });
  return { m, urls };
}
const ok = (json: unknown) => ({ status: 200, json });
const err = (code: number, status = 400) => ({ status, json: { error: { code, message: "boom TOKEN_SECRET_123" } } });
const ins = (...pairs: [string, number][]) => ok({ data: pairs.map(([name, value]) => ({ name, values: [{ value }] })) });
const has = (u: string, s: string) => u.includes(encodeURIComponent(s)) || u.includes(s);

test("Instagram: cuenta con seguidores, publicaciones y alcance del día", async () => {
  const { m, urls } = setup((u) => (u.includes("/insights") ? ok({ data: [{ name: "reach", total_value: { value: 11 } }] }) : ok({ followers_count: 120, media_count: 30 })));
  const r = await m.readAccount("INSTAGRAM", "ig1", "TOK");
  assert.deepEqual(r, { ok: true, followers: 120, mediaCount: 30, reach: 11 });
  assert.ok(urls.every((u) => u.startsWith("https://graph.facebook.com/v21.0/")));
  assert.ok(urls[1].includes("metric=reach") && urls[1].includes("metric_type=total_value"));
});

test("Facebook: seguidores salen del campo de la página, con el token de página recibido", async () => {
  const { m, urls } = setup(() => ok({ followers_count: 77, fan_count: 70 }));
  const r = await m.readAccount("FACEBOOK", "pg1", "PAGE_TOKEN");
  assert.deepEqual(r, { ok: true, followers: 77, mediaCount: null, reach: null });
  assert.equal(urls.length, 1);
  assert.ok(urls[0].includes("access_token=PAGE_TOKEN"));
});

test("Facebook: sin followers_count usa fan_count", async () => {
  const { m } = setup(() => ok({ fan_count: 70 }));
  assert.equal(((await m.readAccount("FACEBOOK", "pg1", "T")) as { followers: number }).followers, 70);
});

test("el alcance de la cuenta no disponible no tumba el resto", async () => {
  const { m } = setup((u) => (u.includes("/insights") ? err(100) : ok({ followers_count: 5, media_count: 1 })));
  assert.deepEqual(await m.readAccount("INSTAGRAM", "ig1", "T"), { ok: true, followers: 5, mediaCount: 1, reach: null });
});

test("errores de acceso salen como clase fija y nunca con el texto de Meta", async () => {
  for (const [code, kind] of [[190, "TOKEN"], [102, "TOKEN"], [10, "NO_PERMISSION"], [200, "NO_PERMISSION"], [4, "RATE_LIMIT"], [17, "RATE_LIMIT"]] as const) {
    const { m } = setup(() => err(code));
    const r = await m.readAccount("INSTAGRAM", "ig1", "SECRET_TOKEN");
    assert.deepEqual(r, { ok: false, kind });
    assert.ok(!JSON.stringify(r).includes("SECRET"));
  }
  const { m } = setup(() => new Error("fetch failed"));
  assert.deepEqual(await m.readAccount("INSTAGRAM", "ig1", "T"), { ok: false, kind: "NETWORK" });
});

test("página de Facebook con token de usuario: #190 es TOKEN, no éxito", async () => {
  const { m } = setup(() => err(190));
  assert.deepEqual(await m.readAccount("FACEBOOK", "pg1", "USER_TOKEN"), { ok: false, kind: "TOKEN" });
});

test("Instagram: lista de publicaciones, un Reel se reconoce y falta de datos queda null", async () => {
  const { m, urls } = setup(() =>
    ok({ data: [
      { id: "m1", media_type: "VIDEO", media_product_type: "REELS", timestamp: "2026-11-02T10:00:00+0000", permalink: "https://www.instagram.com/reel/a/", caption: "Hola", thumbnail_url: "https://x/t.jpg", like_count: 4, comments_count: 1 },
      { id: "m2", media_type: "IMAGE", timestamp: "2026-11-03T10:00:00+0000" },
      { media_type: "IMAGE", timestamp: "2026-11-03T10:00:00+0000" },
      { id: "m4", timestamp: "no es fecha" },
    ] }),
  );
  const r = (await m.listMedia("INSTAGRAM", "ig1", "T", 50)) as { ok: true; items: { externalId: string; mediaType: string; likes: number | null; permalink: string | null }[] };
  assert.deepEqual(r.items.map((i) => [i.externalId, i.mediaType, i.likes, i.permalink]), [["m1", "REEL", 4, "https://www.instagram.com/reel/a/"], ["m2", "IMAGE", null, null]]);
  assert.ok(urls[0].includes("limit=50"));
});

test("Facebook: publicaciones con reacciones, comentarios y compartidos", async () => {
  const { m, urls } = setup(() =>
    ok({ data: [{ id: "p1", message: "Hola", created_time: "2026-11-02T10:00:00+0000", permalink_url: "https://fb.com/p1", attachments: { data: [{ media_type: "video" }] }, reactions: { summary: { total_count: 9 } }, comments: { summary: { total_count: 2 } }, shares: { count: 3 } }] }),
  );
  const r = (await m.listMedia("FACEBOOK", "pg1", "PT", 20)) as { ok: true; items: Record<string, unknown>[] };
  assert.equal(r.items[0].mediaType, "VIDEO");
  assert.deepEqual([r.items[0].likes, r.items[0].comments, r.items[0].shares], [9, 2, 3]);
  assert.ok(urls[0].includes("/pg1/published_posts"));
});

test("Instagram: números de una publicación en una sola consulta", async () => {
  const { m, urls } = setup(() => ins(["reach", 10], ["views", 23], ["saved", 0], ["shares", 0], ["total_interactions", 2]));
  const r = await m.readMedia("INSTAGRAM", "m1", "T");
  assert.deepEqual(r, { ok: true, views: 23, reach: 10, saves: 0, shares: 0, interactions: 2 });
  assert.equal(urls.length, 1);
});

test("Instagram: si una métrica no existe para el tipo, se piden una a una y la que falta queda null (no 0)", async () => {
  const { m, urls } = setup((u) => {
    if (u.includes("metric=reach%2Cviews")) return err(100);
    if (u.includes("metric=views")) return err(100);
    if (u.includes("metric=reach")) return ins(["reach", 8]);
    if (u.includes("metric=saved")) return ins(["saved", 1]);
    if (u.includes("metric=shares")) return ins(["shares", 2]);
    if (u.includes("metric=total_interactions")) return ins(["total_interactions", 5]);
    return err(100);
  });
  const r = await m.readMedia("INSTAGRAM", "m1", "T");
  assert.deepEqual(r, { ok: true, views: null, reach: 8, saves: 1, shares: 2, interactions: 5 });
  assert.equal(urls.length, 6);
});

test("una métrica ausente en la respuesta no toma el valor de otra", async () => {
  const { m } = setup(() => ins(["reach", 10]));
  const r = (await m.readMedia("INSTAGRAM", "m1", "T")) as { views: number | null; reach: number };
  assert.equal(r.reach, 10);
  assert.equal(r.views, null);
});

test("Instagram: permiso faltante o límite en la consulta de la publicación corta la lectura", async () => {
  assert.deepEqual(await setup(() => err(10)).m.readMedia("INSTAGRAM", "m1", "T"), { ok: false, kind: "NO_PERMISSION" });
  assert.deepEqual(await setup(() => err(4, 429)).m.readMedia("INSTAGRAM", "m1", "T"), { ok: false, kind: "RATE_LIMIT" });
});

test("Facebook: métrica con nombre inexistente queda null y la otra se guarda; no se afirma éxito completo", async () => {
  const { m } = setup((u) => (u.includes("post_media_view") ? err(100) : ins(["post_total_media_view_unique", 40])));
  assert.deepEqual(await m.readMedia("FACEBOOK", "p1", "PT"), { ok: true, views: null, reach: 40, saves: null, shares: null, interactions: null });
});

test("solo hace consultas GET de lectura: ninguna URL pertenece a publicar o borrar", async () => {
  const { m, urls } = setup(() => ok({ data: [] }));
  await m.listMedia("INSTAGRAM", "ig1", "T", 5);
  await m.readMedia("INSTAGRAM", "m1", "T");
  assert.ok(urls.every((u) => !/media_publish|\/photos|\/videos/.test(u)));
  assert.ok(has(urls[0], "ig1"));
});

test("2xx sin JSON (cuerpo vacío o HTML) no es éxito ni lanza: queda como no disponible", async () => {
  const { m } = setup(() => ({ status: 200, json: null }));
  assert.deepEqual(await m.readAccount("INSTAGRAM", "ig1", "T"), { ok: false, kind: "UNAVAILABLE" });
  assert.deepEqual(await m.listMedia("INSTAGRAM", "ig1", "T", 5), { ok: false, kind: "UNAVAILABLE" });
  // Una publicación sin ninguna métrica disponible conserva lo que dio la lista (me gusta, comentarios): todo «—», sin lanzar.
  assert.deepEqual(await m.readMedia("INSTAGRAM", "m1", "T"), { ok: true, views: null, reach: null, saves: null, shares: null, interactions: null });
});

test("ids raros se descartan y solo se guardan enlaces https", async () => {
  const { m } = setup(() => ok({ data: [
    { id: "../../me", timestamp: "2026-11-02T10:00:00+0000" },
    { id: "ok1", timestamp: "2026-11-02T10:00:00+0000", permalink: "javascript:alert(1)", thumbnail_url: "http://x/t.jpg", media_url: "https://x/m.jpg" },
  ] }));
  const r = (await m.listMedia("INSTAGRAM", "ig1", "T", 5)) as { items: { externalId: string; permalink: string | null; thumbnailUrl: string | null }[] };
  assert.deepEqual(r.items.map((i) => [i.externalId, i.permalink, i.thumbnailUrl]), [["ok1", null, "https://x/m.jpg"]]);
});

test("Facebook sin permiso de contenido de usuarios: reintenta sin reacciones ni comentarios y deja esos dos en «—»", async () => {
  const { m, urls } = setup((url) =>
    url.includes("reactions") ? err(10) : ok({ data: [{ id: "p1", message: "Hola", created_time: "2026-11-02T10:00:00+0000", permalink_url: "https://fb.com/p1", shares: { count: 3 } }] }),
  );
  const r = (await m.listMedia("FACEBOOK", "pg1", "PT", 20)) as { ok: true; items: Record<string, unknown>[] };
  assert.equal(r.ok, true);
  assert.deepEqual([r.items[0].likes, r.items[0].comments, r.items[0].shares], [null, null, 3]);
  assert.equal(urls.length, 2);
  assert.ok(!urls[1].includes("reactions") && !urls[1].includes("comments"));
});

test("Facebook: si también el reintento falla por permiso, sigue siendo NO_PERMISSION; en Instagram no hay reintento", async () => {
  const f = setup(() => err(10));
  assert.deepEqual(await f.m.listMedia("FACEBOOK", "pg1", "PT", 20), { ok: false, kind: "NO_PERMISSION" });
  assert.equal(f.urls.length, 2);
  const i = setup(() => err(10));
  assert.deepEqual(await i.m.listMedia("INSTAGRAM", "ig1", "T", 20), { ok: false, kind: "NO_PERMISSION" });
  assert.equal(i.urls.length, 1);
});
