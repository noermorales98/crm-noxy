import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { readImageSize, validateImage } from "./image.ts";

const MB = 1024 * 1024;
const jpeg = (over: Partial<{ contentType: string; bytes: number; width: number; height: number }> = {}) => ({
  contentType: "image/jpeg",
  bytes: 2 * MB,
  width: 1080,
  height: 1350, // 4:5
  ...over,
});

test("Instagram rechaza PNG con un motivo que dice qué cambiar", () => {
  const r = validateImage(jpeg({ contentType: "image/png" }), ["INSTAGRAM"]);
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.code, "format");
  assert.match(r.ok === false ? r.message : "", /Instagram solo acepta JPEG/);
});

test("Instagram rechaza una proporción 9:16 y una más ancha que 1,91:1", () => {
  const tall = validateImage(jpeg({ width: 1080, height: 1920 }), ["INSTAGRAM"]);
  assert.equal(tall.ok === false && tall.code, "ratio");
  assert.match(tall.ok === false ? tall.message : "", /4:5 a 1,91:1/);
  const wide = validateImage(jpeg({ width: 1920, height: 1000 }), ["INSTAGRAM"]); // 1,92
  assert.equal(wide.ok === false && wide.code, "ratio");
});

test("Instagram acepta los dos extremos de la proporción: 4:5 y 1,91:1", () => {
  assert.equal(validateImage(jpeg({ width: 800, height: 1000 }), ["INSTAGRAM"]).ok, true);
  assert.equal(validateImage(jpeg({ width: 1910, height: 1000 }), ["INSTAGRAM"]).ok, true);
});

test("Instagram: más de 8 MB se rechaza; justo 8 MB pasa", () => {
  const over = validateImage(jpeg({ bytes: 8 * MB + 1 }), ["INSTAGRAM"]);
  assert.equal(over.ok === false && over.code, "size");
  assert.equal(validateImage(jpeg({ bytes: 8 * MB }), ["INSTAGRAM"]).ok, true);
});

test("Instagram: ancho menor de 320 px se rechaza", () => {
  const r = validateImage(jpeg({ width: 319, height: 399 }), ["INSTAGRAM"]);
  assert.equal(r.ok === false && r.code, "width");
});

test("solo Facebook admite PNG y llega hasta menos de 10 MB", () => {
  assert.equal(validateImage(jpeg({ contentType: "image/png", bytes: 9 * MB, width: 1080, height: 1920 }), ["FACEBOOK"]).ok, true);
  const over = validateImage(jpeg({ contentType: "image/png", bytes: 10 * MB }), ["FACEBOOK"]);
  assert.equal(over.ok === false && over.code, "size");
  const gif = validateImage(jpeg({ contentType: "image/gif" }), ["FACEBOOK"]);
  assert.equal(gif.ok === false && gif.code, "format");
});

test("con Instagram entre los destinos rige el límite de Instagram aunque Facebook esté", () => {
  const r = validateImage(jpeg({ contentType: "image/png" }), ["FACEBOOK", "INSTAGRAM"]);
  assert.equal(r.ok === false && r.code, "format");
  assert.equal(validateImage(jpeg({ bytes: 9 * MB }), ["FACEBOOK", "INSTAGRAM"]).ok === false, true);
});

test("sin destinos o con medidas ilegibles se rechaza con «unreadable»", () => {
  assert.equal(validateImage(jpeg(), []).ok, false);
  const r = validateImage(jpeg({ width: 0, height: 0 }), ["INSTAGRAM"]);
  assert.equal(r.ok === false && r.code, "unreadable");
  assert.match(r.ok === false ? r.message : "", /no se pudo leer/i);
});

// ── lector de dimensiones ───────────────────────────────────────────────────
function png(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
function jpegWithApp(width: number, height: number, appBytes = 40): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (appBytes + 2) >> 8, (appBytes + 2) & 0xff]), Buffer.alloc(appBytes)]);
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  return Buffer.concat([soi, app1, sof]);
}

test("readImageSize lee PNG y JPEG (saltando segmentos APP antes del SOF)", () => {
  assert.deepEqual(readImageSize(png(1080, 1350)), { width: 1080, height: 1350, type: "png" });
  assert.deepEqual(readImageSize(jpegWithApp(1200, 628)), { width: 1200, height: 628, type: "jpeg" });
  assert.deepEqual(readImageSize(jpegWithApp(800, 1000, 3000)), { width: 800, height: 1000, type: "jpeg" });
});

test("readImageSize devuelve null con basura, bytes cortados o un JPEG sin SOF", () => {
  assert.equal(readImageSize(Buffer.from("no soy una imagen")), null);
  assert.equal(readImageSize(Buffer.alloc(0)), null);
  assert.equal(readImageSize(png(10, 10).subarray(0, 20)), null);
  assert.equal(readImageSize(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x00])), null);
});
