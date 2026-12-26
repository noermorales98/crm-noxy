import assert from "node:assert/strict";
import test from "node:test";
import { weekDayCounts, weekDaysSummary } from "./week-content.ts";

const item = (date: string, publishStatus: string) => ({ id: date + publishStatus, title: "", date: `${date}T00:00:00.000Z`, publishStatus });
const clients = [
  { clientId: "a", name: "A", items: [item("2026-12-21", "subido"), item("2026-12-21", "pendiente"), item("2026-12-26", "aprobado")] },
  { clientId: "b", name: "B", items: [item("2026-12-27", "pendiente"), item("2026-12-28", "pendiente")] },
];

test("las piezas se cuentan por día de lunes a domingo y por estado, sumando clientes", () => {
  const days = weekDayCounts(clients, "2026-12-26"); // sábado
  assert.deepEqual(days.map((d) => d.key), ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
  assert.deepEqual([days[0].published, days[0].overdue, days[0].pending], [1, 1, 0]);
  assert.deepEqual([days[5].pending, days[5].isToday, days[6].pending], [1, true, 1]); // hoy aún no está atrasada; el lunes siguiente no entra
});

test("el domingo pertenece a la semana que empezó el lunes anterior", () => {
  assert.equal(weekDayCounts([], "2026-12-27")[0].key, "2026-12-21");
});

test("sin permiso de contenido (sin «hoy») no hay días; el resumen nombra solo días con piezas", () => {
  assert.deepEqual(weekDayCounts([], ""), []);
  assert.equal(weekDaysSummary(weekDayCounts(clients, "2026-12-26")), "Piezas por día: lunes 2 (1 publicada, 1 atrasada); sábado 1 (1 pendiente); domingo 1 (1 pendiente)");
});

test("si la semana llega al tope de lectura no hay gráfico: los últimos días saldrían vacíos sin estarlo", () => {
  const many = (n: number) => [{ clientId: "a", name: "A", items: Array.from({ length: n }, () => item("2026-12-21", "subido")) }];
  assert.equal(weekDayCounts(many(99), "2026-12-26")[0].published, 99);
  assert.deepEqual(weekDayCounts(many(100), "2026-12-26"), []);
});
