import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { pieceStatusAfter } from "./calendar-link.ts";

// Regla del vínculo con el calendario (T113): la pieza pasa a «subido» solo cuando la publicación queda COMPLETA.
test("completa (todas las cuentas publicadas) → la pieza pasa a «subido»", () => {
  assert.equal(pieceStatusAfter({ postStatus: "PUBLISHED", contentItemId: "i1" }), "subido");
});

test("parcial, fallida, procesando, publicando, borrador o programada → la pieza no cambia", () => {
  for (const postStatus of ["PARTIAL", "FAILED", "PROCESSING", "PUBLISHING", "DRAFT", "SCHEDULED"]) {
    assert.equal(pieceStatusAfter({ postStatus, contentItemId: "i1" }), null, postStatus);
  }
});

test("una publicación sin pieza vinculada no toca ninguna pieza", () => {
  assert.equal(pieceStatusAfter({ postStatus: "PUBLISHED", contentItemId: null }), null);
  assert.equal(pieceStatusAfter({ postStatus: "PUBLISHED", contentItemId: undefined }), null);
  assert.equal(pieceStatusAfter({ postStatus: "PUBLISHED", contentItemId: "" }), null);
});
