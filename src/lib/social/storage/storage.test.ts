import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { MemoryStorage } from "./memory.ts";
// @ts-expect-error: node --test carga el .ts directo
import { R2Storage } from "./r2.ts";
// @ts-expect-error: node --test carga el .ts directo
import { signHeaders } from "./sigv4.ts";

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
  assert.ok(url.includes("X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost"));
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
    `<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>T2</NextContinuationToken><Contents><Key>social/a&amp;b.jpg</Key><Size>10</Size><LastModified>2026-12-01T10:00:00.000Z</LastModified></Contents></ListBucketResult>`,
    `<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>social/c.jpg</Key><Size>5</Size></Contents></ListBucketResult>`,
  ];
  let i = 0;
  const { f, calls } = fakeFetch(() => new Response(pages[i++], { status: 200 }));
  const out = await new R2Storage(CFG, f, () => NOW).list("social/");
  assert.deepEqual(out, [{ key: "social/a&b.jpg", bytes: 10, lastModified: new Date("2026-12-01T10:00:00.000Z") }, { key: "social/c.jpg", bytes: 5, lastModified: null }]);
  assert.ok(calls[0].url.includes("list-type=2") && calls[0].url.includes("prefix=social%2F"));
  assert.ok(calls[1].url.includes("continuation-token=T2"));
});

test("R2 sin configuración completa → error claro", () => {
  assert.throws(() => new R2Storage({ ...CFG, bucket: "" }), /R2_BUCKET/);
});

// --- Ronda 1 de revisión de T008 ---
const BAD_KEYS = ["", "../x.jpg", "a/../b.jpg", "a/./b.jpg", "a//b.jpg", "/abs.jpg", "a/b\n.jpg", "a\u0000b", "a/..", "."];

test("las claves con segmentos . o .., vacías o con control se rechazan en todas las operaciones (R2 y doble)", async () => {
  const { f, calls } = fakeFetch(() => new Response(null, { status: 200 }));
  const providers = [new R2Storage(CFG, f, () => NOW), new MemoryStorage()];
  for (const p of providers) {
    for (const k of BAD_KEYS) {
      await assert.rejects(() => p.presignPut(k, "image/jpeg", 10, 300), /clave/i, `presign ${JSON.stringify(k)}`);
      await assert.rejects(() => p.head(k), /clave/i);
      await assert.rejects(() => p.getRange(k, 0, 1), /clave/i);
      await assert.rejects(() => p.delete(k), /clave/i);
    }
  }
  assert.equal(calls.length, 0, "ninguna llamada de red con una clave inválida");
});

test("list exige un prefijo no vacío y válido", async () => {
  const { f, calls } = fakeFetch(() => new Response("<ListBucketResult></ListBucketResult>", { status: 200 }));
  for (const p of [new R2Storage(CFG, f, () => NOW), new MemoryStorage()]) {
    await assert.rejects(() => p.list(""), /prefijo/i);
    await assert.rejects(() => p.list("a/../b/"), /prefijo/i);
  }
  assert.equal(calls.length, 0);
});

test("presignPut ata el tamaño: content-length firmado y bytes inválidos rechazados", async () => {
  const r2 = new R2Storage(CFG, fetch, () => NOW);
  const { url, headers } = await r2.presignPut("social/o1/a.jpg", "image/jpeg", 12345, 300);
  assert.ok(url.includes("X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost"), url);
  assert.equal(headers["content-length"], undefined, "el navegador pone content-length solo; no se le pide que lo fije");
  const other = await r2.presignPut("social/o1/a.jpg", "image/jpeg", 12346, 300);
  assert.notEqual(url.split("X-Amz-Signature=")[1], other.url.split("X-Amz-Signature=")[1]);
  for (const bad of [0, -1, 1.5, Number.NaN]) {
    await assert.rejects(() => r2.presignPut("k.jpg", "image/jpeg", bad, 300), /bytes/i);
  }
});

test("presignPut: ttl entre 1 y 604800 segundos", async () => {
  const r2 = new R2Storage(CFG, fetch, () => NOW);
  for (const bad of [0, -5, 604801, Number.NaN, 1.5]) {
    await assert.rejects(() => r2.presignPut("k.jpg", "image/jpeg", 10, bad), /caducidad|ttl/i);
  }
  assert.ok((await r2.presignPut("k.jpg", "image/jpeg", 10, 604800)).url.includes("X-Amz-Expires=604800"));
});

test("getRange: rango inválido se rechaza y R2 debe contestar 206", async () => {
  const ok = fakeFetch(() => new Response(Buffer.from("abc"), { status: 206 }));
  const r2 = new R2Storage(CFG, ok.f, () => NOW);
  for (const [a, b] of [[5, 2], [-1, 3], [0.5, 2]]) await assert.rejects(() => r2.getRange("k.jpg", a, b), /rango/i);
  assert.equal(ok.calls.length, 0);
  const full = fakeFetch(() => new Response(Buffer.from("objeto completo"), { status: 200 }));
  await assert.rejects(() => new R2Storage(CFG, full.f, () => NOW).getRange("k.jpg", 0, 2), /206|rango/i);
  const m = new MemoryStorage();
  m.put("k.jpg", Buffer.from("abcdef"), "image/jpeg");
  await assert.rejects(() => m.getRange("k.jpg", 5, 2), /rango/i);
  await assert.rejects(() => m.getRange("k.jpg", 10, 12), /rango/i);
  assert.equal((await m.getRange("k.jpg", 4, 100)).toString(), "ef");
});

test("list: entidades numéricas, orden, truncado sin token y tamaño ausente fallan o se normalizan", async () => {
  const xml = `<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>s/b&#38;&#x41;.jpg</Key><Size>1</Size></Contents><Contents><Key>s/a.jpg</Key><Size>2</Size></Contents></ListBucketResult>`;
  const a = fakeFetch(() => new Response(xml, { status: 200 }));
  assert.deepEqual(await new R2Storage(CFG, a.f, () => NOW).list("s/"), [{ key: "s/b&A.jpg", bytes: 1, lastModified: null }, { key: "s/a.jpg", bytes: 2, lastModified: null }]);
  const trunc = fakeFetch(() => new Response(`<ListBucketResult><IsTruncated>true</IsTruncated><Contents><Key>s/a</Key><Size>1</Size></Contents></ListBucketResult>`, { status: 200 }));
  await assert.rejects(() => new R2Storage(CFG, trunc.f, () => NOW).list("s/"), /truncad/i);
  const nosize = fakeFetch(() => new Response(`<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>s/a</Key></Contents></ListBucketResult>`, { status: 200 }));
  await assert.rejects(() => new R2Storage(CFG, nosize.f, () => NOW).list("s/"), /tamaño/i);
  const m = new MemoryStorage();
  m.put("s/z.jpg", Buffer.from("1"), "image/jpeg");
  m.put("s/a.jpg", Buffer.from("1"), "image/jpeg");
  assert.deepEqual((await m.list("s/")).map((o: { key: string }) => o.key), ["s/a.jpg", "s/z.jpg"]);
});

test("R2: la región del ámbito de firma es «auto» en URL prefirmada y en Authorization", async () => {
  const r2 = new R2Storage(CFG, fetch, () => NOW);
  assert.ok((await r2.presignPut("k.jpg", "image/jpeg", 10, 300)).url.includes("%2Fauto%2Fs3%2Faws4_request"));
  const { f, calls } = fakeFetch(() => new Response(null, { status: 404 }));
  await new R2Storage(CFG, f, () => NOW).head("k.jpg");
  assert.match(calls[0].headers.Authorization, /Credential=AK\/20261210\/auto\/s3\/aws4_request/);
});

test("R2 list: la query enviada usa la misma codificación que la firmada y la firma de cada página coincide", async () => {
  const pages = [
    `<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>T 2+x</NextContinuationToken></ListBucketResult>`,
    `<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>`,
  ];
  let i = 0;
  const { f, calls } = fakeFetch(() => new Response(pages[i++], { status: 200 }));
  await new R2Storage(CFG, f, () => NOW).list("social/o 1/*~");
  assert.ok(calls[0].url.endsWith("?list-type=2&prefix=social%2Fo%201%2F%2A~"), calls[0].url);
  assert.ok(!calls[0].url.includes("+"));
  assert.ok(calls[1].url.includes("continuation-token=T%202%2Bx"), calls[1].url);
  const creds = { accessKeyId: "AK", secretAccessKey: "SK", region: "auto" };
  for (const [idx, query] of [
    [0, { "list-type": "2", prefix: "social/o 1/*~" }],
    [1, { "list-type": "2", prefix: "social/o 1/*~", "continuation-token": "T 2+x" }],
  ] as const) {
    const expected = signHeaders({ method: "GET", host: "acct123.r2.cloudflarestorage.com", path: "/noxy-media", query, creds, now: NOW });
    assert.equal(calls[idx].headers.Authorization, expected.Authorization, `página ${idx + 1}`);
  }
});

test("la firma de HEAD y de DELETE incluye el método (distintas entre sí y de GET)", async () => {
  const creds = { accessKeyId: "AK", secretAccessKey: "SK", region: "auto" };
  const sig = (method: string) => signHeaders({ method, host: "acct123.r2.cloudflarestorage.com", path: "/noxy-media/k.jpg", creds, now: NOW }).Authorization;
  const h = fakeFetch(() => new Response(null, { status: 404 }));
  await new R2Storage(CFG, h.f, () => NOW).head("k.jpg");
  const d = fakeFetch(() => new Response(null, { status: 204 }));
  await new R2Storage(CFG, d.f, () => NOW).delete("k.jpg");
  assert.equal(h.calls[0].headers.Authorization, sig("HEAD"));
  assert.equal(d.calls[0].headers.Authorization, sig("DELETE"));
  assert.notEqual(sig("HEAD"), sig("DELETE"));
  assert.notEqual(sig("HEAD"), sig("GET"));
});

test("list: una fecha ilegible se trata como desconocida, nunca como antigua", async () => {
  const f = fakeFetch(() => new Response(`<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>s/a.jpg</Key><Size>1</Size><LastModified>ayer</LastModified></Contents></ListBucketResult>`, { status: 200 }));
  assert.deepEqual(await new R2Storage(CFG, f.f, () => NOW).list("s/"), [{ key: "s/a.jpg", bytes: 1, lastModified: null }]);
});

test("doble en memoria: el listado trae la fecha en que se guardó cada objeto", async () => {
  const m = new MemoryStorage();
  const at = new Date("2026-12-01T00:00:00Z");
  m.put("social/o1/a.jpg", Buffer.from("x"), "image/jpeg", at);
  assert.deepEqual(await m.list("social/o1/"), [{ key: "social/o1/a.jpg", bytes: 1, lastModified: at }]);
});
