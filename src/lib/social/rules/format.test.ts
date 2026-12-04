import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { CAROUSEL_MAX, CAROUSEL_MIN, checkFormat, formatKindOf, validateFormat } from "./format.ts";

const MB = 1024 * 1024;
const img = (over: Record<string, unknown> = {}) => ({ contentType: "image/jpeg", bytes: 2 * MB, width: 1080, height: 1350, ...over });
const vid = (over: Record<string, unknown> = {}) => ({ contentType: "video/mp4", bytes: 50 * MB, width: 1080, height: 1920, durationSec: 30, ...over });
const many = (n: number, over: Record<string, unknown> = {}) => Array.from({ length: n }, () => img(over));
type Bad = { ok: boolean; code: string; message: string; fileIndex?: number };
const bad = (r: unknown): Bad => ((r as Bad).ok ? assert.fail("se esperaba un rechazo") : (r as Bad));

test("el carrusel admite de 2 a 10 imágenes y los límites son los de la dueña", () => {
  assert.equal(CAROUSEL_MIN, 2);
  assert.equal(CAROUSEL_MAX, 10);
  for (const n of [2, 3, 10]) assert.equal(checkFormat("CAROUSEL", many(n), "INSTAGRAM").ok, true, `n=${n}`);
});

test("un carrusel de 1 o de 11 imágenes se rechaza con el motivo y el rango", () => {
  for (const n of [0, 1, 11, 20]) {
    const r = bad(checkFormat("CAROUSEL", many(n), "INSTAGRAM"));
    assert.equal(r.code, "count", `n=${n}`);
    assert.match(r.message, /2 a 10/);
  }
});

test("en un carrusel se señala cuál imagen no cumple", () => {
  const files = [img(), img({ contentType: "image/png" }), img()];
  const r = bad(checkFormat("CAROUSEL", files, "INSTAGRAM"));
  assert.equal(r.fileIndex, 1);
  assert.equal(r.code, "format");
  assert.match(r.message, /2/); // «imagen 2»
});

test("un carrusel no admite video y una imagen sola no admite varias", () => {
  assert.equal(bad(checkFormat("CAROUSEL", [img(), vid()], "INSTAGRAM")).fileIndex, 1);
  assert.equal(bad(checkFormat("IMAGE", many(2), "FACEBOOK")).code, "count");
  assert.equal(checkFormat("IMAGE", many(1), "FACEBOOK").ok, true);
});

test("Reel de Instagram: 3 s a 15 min y hasta 300 MB, con los bordes incluidos", () => {
  assert.equal(checkFormat("REEL", [vid({ durationSec: 3 })], "INSTAGRAM").ok, true);
  assert.equal(checkFormat("REEL", [vid({ durationSec: 900 })], "INSTAGRAM").ok, true);
  assert.equal(checkFormat("REEL", [vid({ bytes: 300 * MB })], "INSTAGRAM").ok, true);
  assert.equal(bad(checkFormat("REEL", [vid({ durationSec: 2.9 })], "INSTAGRAM")).code, "duration");
  assert.equal(bad(checkFormat("REEL", [vid({ durationSec: 901 })], "INSTAGRAM")).code, "duration");
  assert.equal(bad(checkFormat("REEL", [vid({ bytes: 300 * MB + 1 })], "INSTAGRAM")).code, "size");
});

test("Reel de Facebook: 3 a 90 s, proporción entre 9:16 y 16:9 y lado corto de al menos 540 px", () => {
  assert.equal(checkFormat("REEL", [vid({ durationSec: 90 })], "FACEBOOK").ok, true);
  assert.equal(bad(checkFormat("REEL", [vid({ durationSec: 91 })], "FACEBOOK")).code, "duration");
  assert.equal(checkFormat("REEL", [vid({ width: 1920, height: 1080 })], "FACEBOOK").ok, true);
  assert.equal(bad(checkFormat("REEL", [vid({ width: 3000, height: 1000 })], "FACEBOOK")).code, "ratio");
  assert.equal(bad(checkFormat("REEL", [vid({ width: 500, height: 888 })], "FACEBOOK")).code, "resolution");
});

test("un Reel solo acepta MP4 o MOV, y exige conocer la duración", () => {
  assert.equal(bad(checkFormat("REEL", [vid({ contentType: "video/webm" })], "INSTAGRAM")).code, "format");
  assert.equal(bad(checkFormat("REEL", [img()], "FACEBOOK")).code, "format");
  assert.equal(checkFormat("REEL", [vid({ contentType: "video/quicktime" })], "INSTAGRAM").ok, true);
  assert.equal(bad(checkFormat("REEL", [vid({ durationSec: undefined })], "INSTAGRAM")).code, "unreadable");
  assert.equal(bad(checkFormat("REEL", [vid(), vid()], "INSTAGRAM")).code, "count");
});

test("historia de video: hasta 60 s y 100 MB en Instagram; 60 s en Facebook", () => {
  assert.equal(checkFormat("STORY", [vid({ durationSec: 60, bytes: 100 * MB })], "INSTAGRAM").ok, true);
  assert.equal(bad(checkFormat("STORY", [vid({ durationSec: 61 })], "INSTAGRAM")).code, "duration");
  assert.equal(bad(checkFormat("STORY", [vid({ bytes: 100 * MB + 1 })], "INSTAGRAM")).code, "size");
  assert.equal(checkFormat("STORY", [vid({ durationSec: 60 })], "FACEBOOK").ok, true);
  assert.equal(bad(checkFormat("STORY", [vid({ durationSec: 61 })], "FACEBOOK")).code, "duration");
});

test("historia de imagen: Instagram solo JPEG hasta 8 MB; Facebook JPEG o PNG hasta 10 MB", () => {
  assert.equal(checkFormat("STORY", [img({ width: 1080, height: 1920 })], "INSTAGRAM").ok, true);
  assert.equal(bad(checkFormat("STORY", [img({ contentType: "image/png" })], "INSTAGRAM")).code, "format");
  assert.equal(bad(checkFormat("STORY", [img({ bytes: 9 * MB })], "INSTAGRAM")).code, "size");
  assert.equal(checkFormat("STORY", [img({ contentType: "image/png", bytes: 10 * MB })], "FACEBOOK").ok, true);
  assert.equal(bad(checkFormat("STORY", [img({ bytes: 10 * MB + 1 })], "FACEBOOK")).code, "size");
});

test("video normal: en Instagram vale como Reel; en Facebook solo se exige el tipo", () => {
  assert.equal(bad(checkFormat("VIDEO", [vid({ durationSec: 1000 })], "INSTAGRAM")).code, "duration");
  assert.equal(checkFormat("VIDEO", [vid({ durationSec: 12000, bytes: 2000 * MB })], "FACEBOOK").ok, true);
  assert.equal(bad(checkFormat("VIDEO", [vid({ contentType: "video/webm" })], "FACEBOOK")).code, "format");
});

test("con varias redes cada una se juzga aparte y se dice en cuáles se puede publicar", () => {
  const r = validateFormat("REEL", [vid({ durationSec: 120 })], ["INSTAGRAM", "FACEBOOK"]);
  assert.equal(r.ok, false);
  assert.deepEqual(r.publishable, ["INSTAGRAM"]);
  assert.equal(r.byNetwork.INSTAGRAM?.ok, true);
  assert.equal(r.byNetwork.FACEBOOK?.ok, false);
  assert.equal(validateFormat("REEL", [vid()], ["INSTAGRAM", "FACEBOOK"]).ok, true);
});

test("sin cuentas elegidas no hay nada que publicar", () => {
  const r = validateFormat("IMAGE", [img()], []);
  assert.equal(r.ok, false);
  assert.deepEqual(r.publishable, []);
});

test("formatKindOf: una publicación con una imagen es IMAGE, con varias es CAROUSEL; Reel, historia y video se respetan", () => {
  assert.equal(formatKindOf(undefined, 1), "IMAGE");
  assert.equal(formatKindOf("POST", 1), "IMAGE");
  assert.equal(formatKindOf("POST", 3), "CAROUSEL");
  assert.equal(formatKindOf("POST", 0), "IMAGE");
  assert.equal(formatKindOf("REEL", 2), "REEL"); // dos archivos en un Reel es un error que `checkFormat` informa
  assert.equal(formatKindOf("STORY", 1), "STORY");
  assert.equal(formatKindOf("VIDEO", 1), "VIDEO");
});
