import assert from "node:assert/strict";
import test from "node:test";
import { gateByPermission, groupByClient, shiftDateKey, utcDayFromKey, weekRange, zonedDateKey } from "./week-content.ts";

const iso = (d: Date) => d.toISOString();

test("ayudas de fecha: clave en zona, medianoche UTC y desplazamiento", () => {
  assert.equal(zonedDateKey(new Date("2026-12-19T03:00:00Z"), "America/Cancun"), "2026-12-18");
  assert.equal(zonedDateKey(new Date("2026-12-09T12:00:00Z"), "UTC"), "2026-12-09");
  assert.equal(iso(utcDayFromKey("2026-12-19")), "2026-12-19T00:00:00.000Z");
  assert.equal(shiftDateKey("2026-12-30", 3), "2027-01-02");
  assert.equal(shiftDateKey("2026-03-01", -1), "2026-02-28");
});

test("weekRange: un lunes empieza ese mismo día", () => {
  const { start, end } = weekRange(new Date("2026-12-14T15:00:00Z"), "UTC");
  assert.equal(iso(start), "2026-12-14T00:00:00.000Z");
  assert.equal(iso(end), "2026-12-21T00:00:00.000Z");
});

test("weekRange: domingo por la noche sigue en la semana que termina", () => {
  const { start, end } = weekRange(new Date("2026-12-20T23:59:00Z"), "UTC");
  assert.equal(iso(start), "2026-12-14T00:00:00.000Z");
  assert.equal(iso(end), "2026-12-21T00:00:00.000Z");
});

test("weekRange: mitad de semana", () => {
  const { start, end } = weekRange(new Date("2026-12-17T12:00:00Z"), "UTC");
  assert.equal(iso(start), "2026-12-14T00:00:00.000Z");
  assert.equal(iso(end), "2026-12-21T00:00:00.000Z");
});

test("weekRange: America/Cancun (UTC-5) el lunes 01:00 UTC aún es domingo local", () => {
  const { start, end } = weekRange(new Date("2026-12-21T01:00:00Z"), "America/Cancun");
  assert.equal(iso(start), "2026-12-14T00:00:00.000Z");
  assert.equal(iso(end), "2026-12-21T00:00:00.000Z");
});

test("weekRange: Asia/Tokyo (UTC+9) el domingo 16:00 UTC ya es lunes local", () => {
  const { start, end } = weekRange(new Date("2026-12-20T16:00:00Z"), "Asia/Tokyo");
  assert.equal(iso(start), "2026-12-21T00:00:00.000Z");
  assert.equal(iso(end), "2026-12-28T00:00:00.000Z");
});

test("weekRange: cambio de semana en el borde, un minuto antes y después", () => {
  const before = weekRange(new Date("2026-12-20T23:59:59Z"), "UTC");
  const after = weekRange(new Date("2026-12-21T00:00:00Z"), "UTC");
  assert.equal(iso(before.start), "2026-12-14T00:00:00.000Z");
  assert.equal(iso(after.start), "2026-12-21T00:00:00.000Z");
  assert.equal(iso(before.end), iso(after.start));
});

test("weekRange: cruza fin de año", () => {
  const { start, end } = weekRange(new Date("2027-01-01T12:00:00Z"), "UTC");
  assert.equal(iso(start), "2026-12-28T00:00:00.000Z");
  assert.equal(iso(end), "2027-01-04T00:00:00.000Z");
});

test("weekRange: mismas fechas que la ventana de contentUpcoming, con distinto ancho", () => {
  for (const tz of ["UTC", "America/Cancun", "Asia/Tokyo"]) {
    const now = new Date("2026-12-17T03:30:00Z");
    const today = zonedDateKey(now, tz);
    const upcoming = { gte: utcDayFromKey(today), lt: utcDayFromKey(shiftDateKey(today, 7)) };
    const { start, end } = weekRange(now, tz);
    assert.equal(end.getTime() - start.getTime(), upcoming.lt.getTime() - upcoming.gte.getTime());
    assert.ok(start.getTime() <= upcoming.gte.getTime());
    assert.ok(upcoming.gte.getTime() - start.getTime() < 7 * 86_400_000);
    assert.equal(start.getUTCDay(), 1);
  }
});

test("groupByClient agrupa por cliente conservando el orden de primera aparición", () => {
  const items = [
    { clientId: "b", id: 1 },
    { clientId: "a", id: 2 },
    { clientId: "b", id: 3 },
    { clientId: "a", id: 4 },
  ];
  const grouped = groupByClient(items);
  assert.deepEqual(grouped.map((g) => g.clientId), ["b", "a"]);
  assert.deepEqual(grouped[0].items.map((i) => i.id), [1, 3]);
  assert.deepEqual(grouped[1].items.map((i) => i.id), [2, 4]);
  assert.deepEqual(groupByClient([]), []);
});

test("gateByPermission devuelve el valor solo con permiso", () => {
  const empty = { clients: [] };
  const value = { clients: [{ clientId: "a" }] };
  assert.equal(gateByPermission(true, value, empty), value);
  assert.equal(gateByPermission(false, value, empty), empty);
});
