import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { awsEncode, presignUrl, signHeaders } from "./sigv4.ts";

// Vector publicado en la documentación de AWS (URL prefirmada de ejemplo, GET test.txt).
const CREDS = { accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1" };

test("URL prefirmada: coincide con el vector oficial de AWS", () => {
  const url = presignUrl({
    method: "GET",
    host: "examplebucket.s3.amazonaws.com",
    path: "/test.txt",
    creds: CREDS,
    now: new Date("2013-05-24T00:00:00Z"),
    expiresSeconds: 86400,
  });
  assert.ok(url.endsWith("X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404"), url);
  assert.ok(url.includes("X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request"));
});

test("awsEncode: reservados y UTF-8 en porcentaje; «/» solo si se conserva", () => {
  assert.equal(awsEncode("a b/ñ~.-_"), "a%20b%2F%C3%B1~.-_");
  assert.equal(awsEncode("a b/ñ", true), "a%20b/%C3%B1");
});

test("la firma cambia si cambia la hora, el método o una cabecera firmada", () => {
  const base = { host: "h.example.com", path: "/b/k.jpg", creds: CREDS, expiresSeconds: 300 };
  const a = presignUrl({ ...base, method: "PUT", now: new Date("2026-12-10T12:00:00Z"), headers: { "content-type": "image/jpeg" } });
  const b = presignUrl({ ...base, method: "PUT", now: new Date("2026-12-10T12:00:01Z"), headers: { "content-type": "image/jpeg" } });
  const c = presignUrl({ ...base, method: "GET", now: new Date("2026-12-10T12:00:00Z"), headers: { "content-type": "image/jpeg" } });
  const d = presignUrl({ ...base, method: "PUT", now: new Date("2026-12-10T12:00:00Z"), headers: { "content-type": "image/png" } });
  assert.equal(new Set([a, b, c, d].map((u) => u.split("X-Amz-Signature=")[1])).size, 4);
  assert.ok(a.includes("X-Amz-SignedHeaders=content-type%3Bhost"));
});

test("signHeaders devuelve Authorization, fecha y hash, sin repetir host", () => {
  const h = signHeaders({ method: "HEAD", host: "h.example.com", path: "/b/k.jpg", creds: CREDS, now: new Date("2026-12-10T12:00:00Z") });
  assert.match(h.Authorization, /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20261210\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  assert.equal(h["x-amz-date"], "20261210T120000Z");
  assert.equal(h.host, undefined);
});

const AWS_DOCS = { accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1" };
const AWS_NOW = new Date("2013-05-24T00:00:00Z");

test("Authorization: coincide con el vector oficial de AWS «GET Object» con Range", () => {
  const h = signHeaders({ method: "GET", host: "examplebucket.s3.amazonaws.com", path: "/test.txt", creds: AWS_DOCS, now: AWS_NOW, headers: { range: "bytes=0-9" } });
  assert.match(h.Authorization, /SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41$/);
});

test("Authorization: coincide con el vector oficial de AWS «List Objects» (query de dos claves)", () => {
  const h = signHeaders({ method: "GET", host: "examplebucket.s3.amazonaws.com", path: "/", query: { prefix: "J", "max-keys": "2" }, creds: AWS_DOCS, now: AWS_NOW });
  assert.match(h.Authorization, /Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7$/);
});

test("awsEncode también codifica ! * ' ( )", () => {
  assert.equal(awsEncode("!*'()"), "%21%2A%27%28%29");
});
