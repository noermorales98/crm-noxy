import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { isAbandonedUpload, mediaDeletable, retryWindowOpen } from "./retention.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const H = 3600 * 1000;
const D = 24 * H;
const published = { status: "PUBLISHED", attempts: 1, lastAttemptAt: ago(H) } as const;
const failedFresh = { status: "FAILED", attempts: 1, lastAttemptAt: ago(H) } as const;

test("retryWindowOpen: un fallo reciente con intentos disponibles sigue abierto", () => {
  assert.equal(retryWindowOpen(failedFresh, NOW), true);
  assert.equal(retryWindowOpen({ status: "FAILED", attempts: 2, lastAttemptAt: ago(6 * D) }, NOW), true);
});

test("retryWindowOpen se cierra con 3 intentos o pasados 7 días del último", () => {
  assert.equal(retryWindowOpen({ status: "FAILED", attempts: 3, lastAttemptAt: ago(H) }, NOW), false);
  assert.equal(retryWindowOpen({ status: "FAILED", attempts: 1, lastAttemptAt: ago(7 * D + 1) }, NOW), false);
  assert.equal(retryWindowOpen({ status: "FAILED", attempts: 1, lastAttemptAt: ago(7 * D) }, NOW), true, "exactamente 7 días aún cuenta");
});

test("retryWindowOpen: un destino que no está fallido no tiene reintento pendiente", () => {
  assert.equal(retryWindowOpen(published, NOW), false);
  assert.equal(retryWindowOpen({ status: "PENDING", attempts: 0, lastAttemptAt: null }, NOW), false);
});

test("mediaDeletable: todo publicado → se borra", () => {
  assert.equal(mediaDeletable({ targets: [published, published] }, NOW), true);
});

test("mediaDeletable: parcial con reintento posible → NO se borra", () => {
  assert.equal(mediaDeletable({ targets: [published, failedFresh] }, NOW), false);
});

test("mediaDeletable: fallo definitivo (3 intentos o > 7 días) junto a publicados → se borra", () => {
  const exhausted = { status: "FAILED", attempts: 3, lastAttemptAt: ago(H) } as const;
  const stale = { status: "FAILED", attempts: 1, lastAttemptAt: ago(8 * D) } as const;
  assert.equal(mediaDeletable({ targets: [published, exhausted] }, NOW), true);
  assert.equal(mediaDeletable({ targets: [stale] }, NOW), true);
});

test("mediaDeletable: algo pendiente o en curso, o sin destinos → NO se borra", () => {
  assert.equal(mediaDeletable({ targets: [published, { status: "CLAIMED", attempts: 0, lastAttemptAt: null }] }, NOW), false);
  assert.equal(mediaDeletable({ targets: [published, { status: "PENDING", attempts: 0, lastAttemptAt: null }] }, NOW), false);
  assert.equal(mediaDeletable({ targets: [] }, NOW), false);
});

test("isAbandonedUpload: sin publicación y de más de 24 h → abandonada", () => {
  assert.equal(isAbandonedUpload({ createdAt: ago(25 * H), postId: null, deletedAt: null }, NOW), true);
});

test("isAbandonedUpload: reciente, ya borrada, o con una publicación en curso/terminada → no", () => {
  assert.equal(isAbandonedUpload({ createdAt: ago(23 * H), postId: null, deletedAt: null }, NOW), false);
  assert.equal(isAbandonedUpload({ createdAt: ago(48 * H), postId: null, deletedAt: ago(H) }, NOW), false);
  for (const postStatus of ["SCHEDULED", "PUBLISHING", "PARTIAL", "FAILED", "PUBLISHED"]) {
    assert.equal(isAbandonedUpload({ createdAt: ago(48 * H), postId: "p1", postStatus, deletedAt: null }, NOW), false, postStatus);
  }
});

test("isAbandonedUpload: una publicación preparada (DRAFT) que nunca se publicó en 24 h también es abandono", () => {
  assert.equal(isAbandonedUpload({ createdAt: ago(25 * H), postId: "p1", postStatus: "DRAFT", deletedAt: null }, NOW), true);
  assert.equal(isAbandonedUpload({ createdAt: ago(2 * H), postId: "p1", postStatus: "DRAFT", deletedAt: null }, NOW), false);
});

// ── Fase 2 (T103): video asíncrono y fallos de distinta clase ──────────────────────────────────────────────────────
test("un destino PROCESSING (la red aún procesa el video) impide borrar, aunque los demás hayan terminado", () => {
  const processing = { status: "PROCESSING", attempts: 1, lastAttemptAt: ago(H) } as const;
  assert.equal(mediaDeletable({ targets: [published, processing] }, NOW), false);
  assert.equal(mediaDeletable({ targets: [processing] }, NOW), false);
});

test("un destino CLAIMED o PENDING impide borrar", () => {
  assert.equal(mediaDeletable({ targets: [published, { status: "CLAIMED", attempts: 1, lastAttemptAt: ago(H) }] }, NOW), false);
  assert.equal(mediaDeletable({ targets: [published, { status: "PENDING", attempts: 0, lastAttemptAt: null }] }, NOW), false);
});

test("un fallo PERMANENTE (la red rechazó el video) no tiene reintento y el archivo se borra de inmediato", () => {
  const permanent = { status: "FAILED", attempts: 1, lastAttemptAt: ago(H), failKind: "PERMANENT" } as const;
  assert.equal(retryWindowOpen(permanent, NOW), false);
  assert.equal(mediaDeletable({ targets: [published, permanent] }, NOW), true);
  assert.equal(mediaDeletable({ targets: [permanent] }, NOW), true);
});

test("un fallo pasajero con espera pendiente, uno incierto o uno que pide reconectar CONSERVAN el archivo", () => {
  for (const failKind of ["TRANSIENT", "UNKNOWN", "RECONNECT"] as const) {
    const t = { status: "FAILED", attempts: 1, lastAttemptAt: ago(H), failKind } as const;
    assert.equal(mediaDeletable({ targets: [published, t] }, NOW), false, failKind);
  }
});

test("un fallo sin clase (filas de la fase 1) se rige por intentos y ventana, como antes", () => {
  assert.equal(mediaDeletable({ targets: [published, failedFresh] }, NOW), false);
  assert.equal(mediaDeletable({ targets: [published, { status: "FAILED", attempts: 3, lastAttemptAt: ago(H) }] }, NOW), true);
});

test("un fallo pasajero que agotó los 3 intentos ya es definitivo y el archivo se borra", () => {
  assert.equal(mediaDeletable({ targets: [published, { status: "FAILED", attempts: 3, lastAttemptAt: ago(H), failKind: "TRANSIENT" }] }, NOW), true);
});
