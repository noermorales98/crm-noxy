import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { AUTO_SYNC_MIN_INTERVAL_MS, MANUAL_SYNC_MIN_INTERVAL_MS, hasAttachmentPart, hasNewUids, isSyncDue, newUidMessages, requestMinInterval } from "./email-sync-rules.ts";

const now = new Date("2026-11-29T12:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

test("los intervalos son 15 y 2 minutos", () => {
  assert.equal(AUTO_SYNC_MIN_INTERVAL_MS, 15 * 60_000);
  assert.equal(MANUAL_SYNC_MIN_INTERVAL_MS, 2 * 60_000);
});

test("una cuenta nunca sincronizada toca", () => {
  assert.equal(isSyncDue({ lastEmailSyncAt: null, emailSyncAttemptAt: null }, AUTO_SYNC_MIN_INTERVAL_MS, now), true);
});

test("hace menos de 15 minutos no toca; hace más, sí", () => {
  assert.equal(isSyncDue({ lastEmailSyncAt: ago(14), emailSyncAttemptAt: null }, AUTO_SYNC_MIN_INTERVAL_MS, now), false);
  assert.equal(isSyncDue({ lastEmailSyncAt: ago(16), emailSyncAttemptAt: ago(16) }, AUTO_SYNC_MIN_INTERVAL_MS, now), true);
});

test("un intento fallido reciente también frena los reintentos", () => {
  assert.equal(isSyncDue({ lastEmailSyncAt: ago(600), emailSyncAttemptAt: ago(3) }, AUTO_SYNC_MIN_INTERVAL_MS, now), false);
});

test("sin intervalo (cron) siempre toca", () => {
  assert.equal(isSyncDue({ lastEmailSyncAt: now, emailSyncAttemptAt: now }, 0, now), true);
});

test("forzar o resincronizar baja a 2 minutos, nunca a 0", () => {
  assert.equal(requestMinInterval({}), AUTO_SYNC_MIN_INTERVAL_MS);
  assert.equal(requestMinInterval({ force: true }), MANUAL_SYNC_MIN_INTERVAL_MS);
  assert.equal(requestMinInterval({ reset: true }), MANUAL_SYNC_MIN_INTERVAL_MS);
});

test("uidNext indica si hay correos nuevos", () => {
  assert.equal(hasNewUids(11, 10), false);
  assert.equal(hasNewUids(12, 10), true);
  assert.equal(hasNewUids(1, 0), false, "buzón vacío");
  assert.equal(hasNewUids(undefined, 10), true, "sin uidNext hay que mirar");
});

test("IMAP devuelve el último mensaje aunque sea viejo: se filtra y se ordena", () => {
  const list = [{ uid: 12 }, { uid: 10 }, { uid: 11 }];
  assert.deepEqual(newUidMessages(list, 10).map((m: { uid: number }) => m.uid), [11, 12]);
  assert.deepEqual(newUidMessages([{ uid: 10 }], 10), []);
});

test("detecta adjuntos reales en bodyStructure, no imágenes incrustadas", () => {
  assert.equal(hasAttachmentPart(undefined), false);
  assert.equal(hasAttachmentPart({ childNodes: [{ disposition: "inline" }, { childNodes: [{ disposition: "ATTACHMENT" }] }] }), true);
  assert.equal(hasAttachmentPart({ childNodes: [{ disposition: "inline" }] }), false);
});
