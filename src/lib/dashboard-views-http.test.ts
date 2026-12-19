import assert from "node:assert/strict";
import test from "node:test";
import { hasViewsSession, httpForViewError } from "./dashboard-views-http.ts";
import { ViewConflict } from "./dashboard-views-service.ts";
import { ViewError, nameErrorMessage } from "./dashboard-views.ts";

test("name duplicate -> 409 con el mensaje de duplicado", () => {
  assert.deepEqual(httpForViewError(new ViewError("name", "duplicate")), {
    status: 409,
    body: { error: nameErrorMessage("duplicate"), code: "name" },
  });
});

test("name empty y too-long -> 400 con su mensaje", () => {
  assert.deepEqual(httpForViewError(new ViewError("name", "empty")), { status: 400, body: { error: nameErrorMessage("empty"), code: "name" } });
  assert.deepEqual(httpForViewError(new ViewError("name", "too-long")), { status: 400, body: { error: nameErrorMessage("too-long"), code: "name" } });
});

test("limit, last y not-restorable -> 422", () => {
  assert.deepEqual(httpForViewError(new ViewError("limit")), { status: 422, body: { error: "Llegaste al máximo de vistas", code: "limit" } });
  assert.deepEqual(httpForViewError(new ViewError("last")), { status: 422, body: { error: "No puedes borrar tu última vista", code: "last" } });
  assert.deepEqual(httpForViewError(new ViewError("not-restorable")), {
    status: 422,
    body: { error: "Esta vista no se puede restaurar", code: "not-restorable" },
  });
});

test("not-found -> 404", () => {
  assert.deepEqual(httpForViewError(new ViewError("not-found")), { status: 404, body: { error: "Vista no encontrada", code: "not-found" } });
});

test("ViewConflict -> 409 «Intenta de nuevo»", () => {
  assert.deepEqual(httpForViewError(new ViewConflict()), { status: 409, body: { error: "Intenta de nuevo", code: "conflict" } });
});

test("esquema ausente -> 503", () => {
  for (const code of ["P2021", "P2022"]) {
    assert.deepEqual(httpForViewError(Object.assign(new Error("x"), { code })), {
      status: 503,
      body: { error: "Las vistas aún no están disponibles", code: "VIEWS_UNAVAILABLE" },
    });
  }
});

test("un Error genérico devuelve null", () => {
  assert.equal(httpForViewError(new Error("boom")), null);
  assert.equal(httpForViewError("x"), null);
  assert.equal(httpForViewError(null), null);
});

test("hasViewsSession exige user.id y organización", () => {
  assert.equal(hasViewsSession(null), false);
  assert.equal(hasViewsSession(undefined), false);
  assert.equal(hasViewsSession({ user: { id: "u" } }), false);
  assert.equal(hasViewsSession({ user: {}, currentOrganizationId: "o" }), false);
  assert.equal(hasViewsSession({ currentOrganizationId: "o" }), false);
  assert.equal(hasViewsSession({ user: { id: "" }, currentOrganizationId: "o" }), false);
  assert.equal(hasViewsSession({ user: { id: "u" }, currentOrganizationId: "" }), false);
  assert.equal(hasViewsSession({ user: { id: "u" }, currentOrganizationId: "o" }), true);
});
