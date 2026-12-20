import assert from "node:assert/strict";
import test from "node:test";
import { activeBodySchema, createBodySchema, patchBodySchema, viewIdSchema } from "./dashboard-views-schemas.ts";

const valid = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

test("PATCH: {name} válido, {widgets,tabs} válido, {restore:true} válido", () => {
  assert.ok(valid(patchBodySchema, { name: "Hola" }));
  assert.ok(valid(patchBodySchema, { widgets: ["a"], tabs: ["t"] }));
  assert.ok(valid(patchBodySchema, { restore: true }));
});

test("PATCH: {restore:false}, mezcla y claves extra son inválidos", () => {
  assert.ok(!valid(patchBodySchema, { restore: false }));
  assert.ok(!valid(patchBodySchema, { name: "x", widgets: [], tabs: [] }));
  assert.ok(!valid(patchBodySchema, { name: "x", extra: 1 }));
  assert.ok(!valid(patchBodySchema, { widgets: [], tabs: [], extra: 1 }));
  assert.ok(!valid(patchBodySchema, { restore: true, extra: 1 }));
  assert.ok(!valid(patchBodySchema, {}));
  assert.ok(!valid(patchBodySchema, null));
});

test("PATCH: topes de longitud de listas, ids y nombre", () => {
  assert.ok(valid(patchBodySchema, { widgets: Array.from({ length: 100 }, () => "a"), tabs: [] }));
  assert.ok(!valid(patchBodySchema, { widgets: Array.from({ length: 101 }, () => "a"), tabs: [] }));
  assert.ok(!valid(patchBodySchema, { widgets: [], tabs: Array.from({ length: 101 }, () => "a") }));
  assert.ok(valid(patchBodySchema, { widgets: ["a".repeat(100)], tabs: [] }));
  assert.ok(!valid(patchBodySchema, { widgets: ["a".repeat(101)], tabs: [] }));
  assert.ok(!valid(patchBodySchema, { widgets: [], tabs: ["a".repeat(101)] }));
  assert.ok(valid(patchBodySchema, { name: "a".repeat(200) }));
  assert.ok(!valid(patchBodySchema, { name: "a".repeat(201) }));
});

test("POST: from obligatorio y dentro del enum, name hasta 200", () => {
  assert.ok(valid(createBodySchema, { name: "x", from: "empty" }));
  for (const from of ["mi-dia", "ventas", "contenido"]) assert.ok(valid(createBodySchema, { name: "x", from }));
  assert.ok(!valid(createBodySchema, { name: "x", from: "otra" }));
  assert.ok(!valid(createBodySchema, { name: "x" }));
  assert.ok(valid(createBodySchema, { name: "a".repeat(200), from: "empty" }));
  assert.ok(!valid(createBodySchema, { name: "a".repeat(201), from: "empty" }));
  assert.ok(!valid(createBodySchema, { from: "empty" }));
});

test("id de vista: de 1 a 100 caracteres; PUT active usa el mismo id", () => {
  assert.ok(valid(viewIdSchema, "a"));
  assert.ok(valid(viewIdSchema, "a".repeat(100)));
  assert.ok(!valid(viewIdSchema, ""));
  assert.ok(!valid(viewIdSchema, "a".repeat(101)));
  assert.ok(valid(activeBodySchema, { id: "x" }));
  assert.ok(!valid(activeBodySchema, { id: "" }));
  assert.ok(!valid(activeBodySchema, { id: "a".repeat(101) }));
  assert.ok(!valid(activeBodySchema, {}));
});

test("F10 createBodySchema admite copyOf opcional y lo acota", () => {
  assert.ok(valid(createBodySchema, { name: "Copia", from: "empty", copyOf: "abc" }));
  assert.ok(valid(createBodySchema, { name: "Copia", from: "empty" }));
  assert.ok(!valid(createBodySchema, { name: "Copia", from: "empty", copyOf: "" }));
  assert.ok(!valid(createBodySchema, { name: "Copia", from: "empty", copyOf: "x".repeat(101) }));
});
