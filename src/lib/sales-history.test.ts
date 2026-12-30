import test from "node:test";
import assert from "node:assert/strict";
import { historyRange, historyWhere, historyYears, saleStatus } from "./sales-history.ts";

test("todos: lo archivado más las ganadas sin archivar; un perdido sin archivar no entra", () => {
  assert.deepEqual(historyWhere("all", null), { AND: [{ OR: [{ isArchived: true }, { isArchived: false, stage: { isWon: true } }] }] });
});

test("ganados no exige archivado; perdidos sí", () => {
  assert.deepEqual(historyWhere("won", null), { AND: [{ stage: { isWon: true } }] });
  assert.deepEqual(historyWhere("lost", null), { AND: [{ isArchived: true, stage: { isLost: true } }] });
});

test("el período se suma al alcance sin sustituirlo", () => {
  const where = historyWhere("all", historyRange(2026, 12, "America/Cancun"));
  assert.equal(where.AND.length, 2);
});

test("el mes se corta en la zona de la organización: una venta del 31 por la noche es de diciembre", () => {
  const range = historyRange(2026, 12, "America/Cancun")!;
  assert.equal(range.gte.toISOString(), "2026-12-01T05:00:00.000Z");
  assert.equal(range.lt.toISOString(), "2027-01-01T05:00:00.000Z");
});

test("sin mes, el año completo; sin año, sin período", () => {
  const range = historyRange(2026, null, "America/Cancun")!;
  assert.equal(range.gte.toISOString(), "2026-01-01T05:00:00.000Z");
  assert.equal(range.lt.toISOString(), "2027-01-01T05:00:00.000Z");
  assert.equal(historyRange(null, null, "America/Cancun"), null);
});

test("archivada = confirmada; sin archivar = en proceso", () => {
  assert.equal(saleStatus({ isArchived: true }), "Confirmada");
  assert.equal(saleStatus({ isArchived: false }), "En proceso");
});

test("el selector de año incluye el año en curso", () => {
  assert.deepEqual(historyYears(2027), [2027, 2026, 2025, 2024]);
});
