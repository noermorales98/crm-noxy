import assert from "node:assert/strict";
import test from "node:test";
import { loadWeekContent, type WeekFindMany, type WeekItemRow } from "./week-content.ts";

const row = (id: string, clientId: string, clientName: string, iso: string): WeekItemRow => ({
  id,
  title: `Pieza ${id}`,
  date: new Date(iso),
  publishStatus: "programado",
  clientId,
  client: { name: clientName },
});

function fake(rows: WeekItemRow[]) {
  const calls: Parameters<WeekFindMany>[0][] = [];
  const findMany: WeekFindMany = async (args) => {
    calls.push(args);
    return rows;
  };
  return { calls, findMany };
}
const NOW = new Date("2026-12-16T15:00:00Z"); // miércoles
const base = { organizationId: "org-1", now: NOW, timeZone: "UTC" };

test("AC15: sin permiso de Contenido no consulta ni devuelve nada", async () => {
  const { calls, findMany } = fake([row("1", "c1", "Cliente", "2026-12-16T00:00:00Z")]);
  const out = await loadWeekContent({ ...base, access: { content: false }, findMany });
  assert.deepEqual(out, { clients: [] });
  assert.equal(calls.length, 0);
});

test("con permiso: filtra por organización, por la semana lunes–lunes, con orden y tope", async () => {
  const { calls, findMany } = fake([]);
  const out = await loadWeekContent({ ...base, access: { content: true }, findMany });
  assert.deepEqual(out, { clients: [], today: "2026-12-16" });
  assert.equal(calls.length, 1);
  const q = calls[0];
  assert.equal(q.where.organizationId, "org-1");
  assert.equal(q.where.date.gte.toISOString(), "2026-12-14T00:00:00.000Z");
  assert.equal(q.where.date.lt.toISOString(), "2026-12-21T00:00:00.000Z");
  assert.equal(q.take, 100);
  assert.deepEqual(q.orderBy, [{ date: "asc" }, { time: "asc" }]);
});

test("agrupa por cliente con su nombre, título, fecha ISO y estado", async () => {
  const { findMany } = fake([
    row("1", "c1", "Ana", "2026-12-15T00:00:00Z"),
    row("2", "c2", "Beto", "2026-12-16T00:00:00Z"),
    row("3", "c1", "Ana", "2026-12-17T00:00:00Z"),
  ]);
  const out = await loadWeekContent({ ...base, access: { content: true }, findMany });
  assert.deepEqual(out, {
    today: "2026-12-16",
    clients: [
      {
        clientId: "c1",
        name: "Ana",
        items: [
          { id: "1", title: "Pieza 1", date: "2026-12-15T00:00:00.000Z", publishStatus: "programado" },
          { id: "3", title: "Pieza 3", date: "2026-12-17T00:00:00.000Z", publishStatus: "programado" },
        ],
      },
      { clientId: "c2", name: "Beto", items: [{ id: "2", title: "Pieza 2", date: "2026-12-16T00:00:00.000Z", publishStatus: "programado" }] },
    ],
  });
});
