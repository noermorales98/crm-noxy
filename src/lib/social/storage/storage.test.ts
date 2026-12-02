import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { MemoryStorage } from "./memory.ts";
// @ts-expect-error: node --test carga el .ts directo
import { R2Storage } from "./r2.ts";

const CFG = { accountId: "acct123", accessKeyId: "AK", secretAccessKey: "SK", bucket: "noxy-media" };
const NOW = new Date("2026-12-10T12:00:00Z");

test("doble en memoria: head, rango, listado y borrado idempotente", async () => {
  const m = new MemoryStorage();
  m.put("social/o1/a.jpg", Buffer.from("0123456789"), "image/jpeg");
  m.put("social/o1/b.jpg", Buffer.from("xy"), "image/jpeg");
  m.put("otra/c.jpg", Buffer.from("z"), "image/jpeg");
  assert.deepEqual(await m.head("social/o1/a.jpg"), { bytes: 10, contentType: "image/jpeg" });
  assert.equal(await m.head("no/existe"), null);
  assert.equal((await m.getRange("social/o1/a.jpg", 2, 4)).toString(), "234");
  assert.deepEqual((await m.list("social/o1/")).map((o: { key: string }) => o.key).sort(), ["social/o1/a.jpg", "social/o1/b.jpg"]);
  await m.delete("social/o1/a.jpg");
  await m.delete("social/o1/a.jpg");
  assert.equal(await m.head("social/o1/a.jpg"), null);
});

test("R2 presignPut: URL de ruta con bucket, clave codificada, tiempo y content-type firmado", async () => {
  const r2 = new R2Storage(CFG, fetch, () => NOW);
  const { url, headers } = await r2.presignPut("social/o 1/ñ.jpg", "image/jpeg", 100, 300);
  assert.ok(url.startsWith("https://acct123.r2.cloudflarestorage.com/noxy-media/social/o%201/%C3%B1.jpg?"), url);
  assert.ok(url.includes("X-Amz-Expires=300") && url.includes("X-Amz-Date=20261210T120000Z"));
  assert.ok(url.includes("X-Amz-SignedHeaders=content-type%3Bhost"));
  assert.deepEqual(headers, { "content-type": "image/jpeg" });
});

function fakeFetch(handler: (url: string, init: RequestInit) => Response) {
  const calls: { url: string; method: string; headers: Record<string, string> }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: String(init.method), headers: init.headers as Record<string, string> });
    return handler(url, init);
  }) as unknown as typeof fetch;
  return { f, calls };
}

test("R2 delete: 404 y 204 no fallan; un 500 sí", async () => {
  for (const status of [204, 404]) {
    const { f, calls } = fakeFetch(() => new Response(null, { status }));
    await new R2Storage(CFG, f, () => NOW).delete("k.jpg");
    assert.equal(calls[0].method, "DELETE");
    assert.match(calls[0].headers.Authorization, /^AWS4-HMAC-SHA256 /);
  }
  const { f } = fakeFetch(() => new Response("boom", { status: 500 }));
  await assert.rejects(() => new R2Storage(CFG, f, () => NOW).delete("k.jpg"), /500/);
});

test("R2 head: 404 → null; 200 → tamaño y tipo", async () => {
  const none = fakeFetch(() => new Response(null, { status: 404 }));
  assert.equal(await new R2Storage(CFG, none.f, () => NOW).head("k"), null);
  const ok = fakeFetch(() => new Response(null, { status: 200, headers: { "content-length": "42", "content-type": "image/jpeg" } }));
  assert.deepEqual(await new R2Storage(CFG, ok.f, () => NOW).head("k"), { bytes: 42, contentType: "image/jpeg" });
});

test("R2 getRange envía Range firmado y devuelve los bytes", async () => {
  const { f, calls } = fakeFetch(() => new Response(Buffer.from("abc"), { status: 206 }));
  const buf = await new R2Storage(CFG, f, () => NOW).getRange("k.jpg", 0, 2);
  assert.equal(buf.toString(), "abc");
  assert.equal(calls[0].headers.range, "bytes=0-2");
  assert.match(calls[0].headers.Authorization, /SignedHeaders=host;range;x-amz-content-sha256;x-amz-date/);
});

test("R2 list: lee claves y tamaños, decodifica XML y sigue la paginación", async () => {
  const pages = [
    `<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>T2</NextContinuationToken><Contents><Key>social/a&amp;b.jpg</Key><Size>10</Size></Contents></ListBucketResult>`,
    `<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>social/c.jpg</Key><Size>5</Size></Contents></ListBucketResult>`,
  ];
  let i = 0;
  const { f, calls } = fakeFetch(() => new Response(pages[i++], { status: 200 }));
  const out = await new R2Storage(CFG, f, () => NOW).list("social/");
  assert.deepEqual(out, [{ key: "social/a&b.jpg", bytes: 10 }, { key: "social/c.jpg", bytes: 5 }]);
  assert.ok(calls[0].url.includes("list-type=2") && calls[0].url.includes("prefix=social%2F"));
  assert.ok(calls[1].url.includes("continuation-token=T2"));
});

test("R2 sin configuración completa → error claro", () => {
  assert.throws(() => new R2Storage({ ...CFG, bucket: "" }), /R2_BUCKET/);
});
