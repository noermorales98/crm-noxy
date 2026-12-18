import assert from "node:assert/strict";
import test from "node:test";
import { CONTENT_ENTER_MS, SKELETON_DELAY_MS, enterDelay } from "./useContentTransition.ts";

test("la pantalla de carga espera antes de verse; el contenido listo entra sin esperar", () => {
  assert.equal(enterDelay(false), 0);
  assert.equal(enterDelay(true), SKELETON_DELAY_MS);
  assert.ok(SKELETON_DELAY_MS < 300 && CONTENT_ENTER_MS <= 300, "rutina rápida (150–300ms), sin hacer esperar");
});
