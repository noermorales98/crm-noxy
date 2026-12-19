import assert from "node:assert/strict";
import test from "node:test";
import { isMissingSchemaError } from "./db-errors.ts";

test("isMissingSchemaError reconoce P2021 y P2022", () => {
  assert.equal(isMissingSchemaError({ code: "P2021" }), true);
  assert.equal(isMissingSchemaError(Object.assign(new Error("x"), { code: "P2022" })), true);
});

test("isMissingSchemaError rechaza otros errores y valores no objeto", () => {
  assert.equal(isMissingSchemaError({ code: "P2002" }), false);
  assert.equal(isMissingSchemaError(new Error("P2021")), false);
  assert.equal(isMissingSchemaError(null), false);
  assert.equal(isMissingSchemaError(undefined), false);
  assert.equal(isMissingSchemaError("P2021"), false);
});
