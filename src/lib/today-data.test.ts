import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DbUnavailableError } from "./db-errors.ts";
import {
  appointmentWhere,
  contentWhere,
  dayBounds,
  followUpWhere,
  loadToday,
  nextAppointmentWhere,
  taskWhere,
  type TodayQueries,
} from "./today-data.ts";

const d = (iso: string) => new Date(iso);
const NOW = d("2026-12-18T14:00:00Z"); // 09:00 locales (Cancún UTC-5)
const ctx = (o: Record<string, unknown> = {}) => ({
  organizationId: "org1",
  userId: "u1",
  role: "OWNER" as const,
  permissions: null,
  now: NOW,
  ...o,
});

function fakeQueries(over: Partial<TodayQueries> = {}) {
  const calls: Record<string, unknown[]> = { tasks: [], followUps: [], content: [], appointments: [], nextAppointment: [] };
  const q: TodayQueries = {
    timeZone: async () => "America/Cancun",
    tasks: async (a) => (calls.tasks.push(a), { rows: [], total: 0 }),
    followUps: async (a) => (calls.followUps.push(a), { rows: [], total: 0 }),
    content: async (a) => (calls.content.push(a), { rows: [], total: 0 }),
    appointments: async (a) => (calls.appointments.push(a), { rows: [], total: 0 }),
    nextAppointment: async (a) => (calls.nextAppointment.push(a), null),
    ...over,
  };
  return { q, calls };
}

test("dayBounds: límites del día en la zona de la organización", () => {
  const b = dayBounds(NOW, "America/Cancun");
  assert.equal(b.startOfDay.toISOString(), "2026-12-18T05:00:00.000Z");
  assert.equal(b.startOfNextDay.toISOString(), "2026-12-19T05:00:00.000Z");
  assert.equal(b.utcToday.toISOString(), "2026-12-18T00:00:00.000Z");
});

test("AC3: la consulta de tareas filtra por assignedToId = userId y por organización", () => {
  const b = dayBounds(NOW, "America/Cancun");
  const w = taskWhere({ organizationId: "org1", userId: "u1" }, b) as Record<string, unknown>;
  assert.equal(w.assignedToId, "u1");
  assert.equal(w.organizationId, "org1");
  assert.equal(w.isCompleted, false);
  assert.deepEqual(w.dueDate, { lt: b.startOfNextDay, not: new Date(b.utcToday.getTime() + 86_400_000) });
});

test("AC3: loadToday pasa userId y organización a la consulta de tareas, con take 6", async () => {
  const { q, calls } = fakeQueries();
  await loadToday(ctx(), q);
  const a = calls.tasks[0] as { userId: string; organizationId: string; take: number };
  assert.equal(a.userId, "u1");
  assert.equal(a.organizationId, "org1");
  assert.equal(a.take, 6);
  for (const k of ["followUps", "content", "appointments"]) {
    assert.equal((calls[k][0] as { take: number }).take, 6, k);
  }
});

test("tarea de mañana en Cancún cerca de medianoche queda fuera del límite", () => {
  const now = d("2026-12-19T03:30:00Z"); // 22:30 del 18 locales
  const b = dayBounds(now, "America/Cancun");
  const w = taskWhere({ organizationId: "o", userId: "u" }, b) as { dueDate: { lt: Date } };
  const tomorrowLocal = d("2026-12-19T15:00:00Z"); // 19 dic, 10:00 locales
  const todayLocal = d("2026-12-19T02:00:00Z"); // 18 dic, 21:00 locales
  assert.ok(tomorrowLocal.getTime() >= w.dueDate.lt.getTime(), "mañana excluida");
  assert.ok(todayLocal.getTime() < w.dueDate.lt.getTime(), "hoy incluida");
  assert.equal(w.dueDate.lt.toISOString(), "2026-12-19T05:00:00.000Z");
});

test("seguimientos: archivados, ganados y perdidos fuera; vence hasta fin de hoy", () => {
  const b = dayBounds(NOW, "America/Cancun");
  const w = followUpWhere({ organizationId: "org1", userId: "u1" }, b) as Record<string, unknown>;
  assert.equal(w.isArchived, false);
  assert.deepEqual(w.stage, { isWon: false, isLost: false });
  assert.deepEqual(w.followUpAt, { lt: b.startOfNextDay });
  assert.equal(w.organizationId, "org1");
});

test("contenido: no subido y fecha anterior al día UTC de hoy", () => {
  const b = dayBounds(NOW, "America/Cancun");
  const w = contentWhere({ organizationId: "org1", userId: "u1" }, b) as Record<string, unknown>;
  assert.deepEqual(w.publishStatus, { not: "subido" });
  assert.deepEqual(w.date, { lt: b.utcToday });
  assert.equal(w.organizationId, "org1");
});

test("citas: canceladas fuera, hoy en zona de la org y aún no terminadas", () => {
  const b = dayBounds(NOW, "America/Cancun");
  const w = appointmentWhere({ organizationId: "org1", userId: "u1" }, b, NOW) as Record<string, unknown>;
  assert.deepEqual(w.status, { not: "CANCELLED" });
  assert.deepEqual(w.startTime, { gte: b.startOfDay, lt: b.startOfNextDay });
  assert.deepEqual(w.endTime, { gte: NOW });
  assert.equal(w.organizationId, "org1");
  const n = nextAppointmentWhere({ organizationId: "org1", userId: "u1" }, b) as Record<string, unknown>;
  assert.deepEqual(n.status, { not: "CANCELLED" });
  assert.deepEqual(n.startTime, { gte: b.startOfNextDay });
  assert.equal(n.organizationId, "org1");
});

test("AC4: sin permiso content no se consulta contenido y no hay filas ni «más»", async () => {
  const { q, calls } = fakeQueries({
    content: async (a) => {
      calls.content.push(a);
      return { rows: [{ id: "c1", clientId: "cl", title: "x", date: d("2026-12-10T00:00:00Z") }], total: 9 };
    },
  });
  const m = await loadToday(ctx({ role: "MEMBER", permissions: { content: false } }), q);
  assert.equal(calls.content.length, 0);
  assert.ok(!m.rows.some((r) => r.source === "content"));
  assert.ok(!m.more.some((x) => x.source === "content"));
  const withPerm = await loadToday(ctx({ role: "MEMBER", permissions: { content: true } }), q);
  assert.equal(calls.content.length, 1);
  assert.ok(withPerm.rows.some((r) => r.source === "content"));
});

test("AC12: una consulta que lanza queda en failed y las demás siguen", async () => {
  const { q } = fakeQueries({
    followUps: async () => {
      throw new Error("boom");
    },
    tasks: async () => ({ rows: [{ id: "t1", title: "T", dueDate: d("2026-12-17T15:00:00Z") }], total: 1 }),
  });
  const m = await loadToday(ctx(), q);
  assert.deepEqual(m.failed.map((f) => f.source), ["followUp"]);
  assert.deepEqual(m.rows.map((r) => r.key), ["task:t1"]);
  assert.equal(m.empty, false);
});

test("todas las consultas con error de BD no disponible → rechaza", async () => {
  const boom = async () => {
    throw new DbUnavailableError();
  };
  const { q } = fakeQueries({ tasks: boom, followUps: boom, content: boom, appointments: boom });
  await assert.rejects(loadToday(ctx(), q), (e: unknown) => e instanceof DbUnavailableError);
});

test("todas fallan con error ordinario → no rechaza, las cuatro en failed", async () => {
  const boom = async () => {
    throw new Error("x");
  };
  const { q } = fakeQueries({ tasks: boom, followUps: boom, content: boom, appointments: boom });
  const m = await loadToday(ctx(), q);
  assert.equal(m.failed.length, 4);
});

test("sin permiso, solo las consultas lanzadas cuentan para «todas fallan»", async () => {
  const boom = async () => {
    throw new DbUnavailableError();
  };
  const { q } = fakeQueries({ tasks: boom, followUps: boom, appointments: boom });
  await assert.rejects(loadToday(ctx({ role: "MEMBER", permissions: { content: false } }), q));
});

test("totales pasan a «Ver N más»", async () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, title: "T", dueDate: d(`2026-12-1${i}T15:00:00Z`) }));
  const { q } = fakeQueries({ tasks: async () => ({ rows, total: 14 }) });
  const m = await loadToday(ctx(), q);
  assert.equal(m.rows.length, 3);
  assert.equal(m.more.find((x) => x.source === "task")?.count, 11);
});

test("estado vacío consulta la próxima cita; con filas no", async () => {
  const next = { id: "a9", title: "Futura", startTime: d("2026-12-21T16:00:00Z"), endTime: d("2026-12-21T17:00:00Z") };
  const empty = fakeQueries({ nextAppointment: async () => next });
  const m = await loadToday(ctx(), empty.q);
  assert.equal(m.empty, true);
  assert.equal(m.nextAppointment?.href, "/appointments/a9");

  const busy = fakeQueries({ tasks: async () => ({ rows: [{ id: "t", title: "T", dueDate: d("2026-12-18T15:00:00Z") }], total: 1 }) });
  await loadToday(ctx(), busy.q);
  assert.equal(busy.calls.nextAppointment.length, 0);
});

test("los límites de «hoy» que reciben las consultas salen de la zona de la organización", async () => {
  // 2026-12-19T05:30Z = 18 dic 23:30 en Ciudad de México (UTC−6): el día siguiente empieza a las 06:00Z.
  const { q, calls } = fakeQueries({ timeZone: async () => "America/Mexico_City" });
  await loadToday(ctx({ now: d("2026-12-19T05:30:00Z") }), q);
  const a = calls.tasks[0] as { bounds: { startOfNextDay: Date } };
  assert.equal(a.bounds.startOfNextDay.toISOString(), "2026-12-19T06:00:00.000Z");
});

test("usa la zona horaria de la organización", async () => {
  const { q } = fakeQueries({
    timeZone: async () => "America/Mexico_City",
    tasks: async () => ({ rows: [{ id: "t", title: "T", dueDate: d("2026-12-18T15:00:00Z") }], total: 1 }),
  });
  const m = await loadToday(ctx(), q);
  assert.equal(m.rows[0].when, "hoy");
});

test("sin caché: el módulo no referencia withDbFallback", () => {
  const src = readFileSync(new URL("./today-data.ts", import.meta.url), "utf8");
  assert.ok(!src.includes("withDbFallback"));
});

const appt = (id: string, startIso: string, href?: string) => ({
  id, title: `Evento ${id}`, startTime: d(startIso), endTime: d(new Date(d(startIso).getTime() + 3_600_000).toISOString()), ...(href ? { href } : {}),
});

test("F3 loadToday suma los eventos de Google a las citas, en orden y en el total", async () => {
  const { q } = fakeQueries({
    appointments: async () => ({ rows: [appt("crm", "2026-12-18T17:00:00Z")], total: 1 }),
    googleEvents: async () => [appt("g1", "2026-12-19T01:00:00Z", "/appointments"), appt("g0", "2026-12-18T15:00:00Z", "/appointments")],
  });
  const m = await loadToday(ctx(), q);
  assert.deepEqual(m.rows.map((r) => r.id), ["g0", "crm", "g1"]);
  assert.deepEqual(m.rows.map((r) => r.href), ["/appointments", "/appointments/crm", "/appointments"]);
  assert.deepEqual(m.failed, []);
});

test("F3 si Google falla, «Hoy» sigue con las citas del CRM y no marca la fuente como caída", async () => {
  const { q } = fakeQueries({
    appointments: async () => ({ rows: [appt("crm", "2026-12-18T17:00:00Z")], total: 1 }),
    googleEvents: async () => {
      throw new Error("google caído");
    },
  });
  const m = await loadToday(ctx(), q);
  assert.deepEqual(m.rows.map((r) => r.id), ["crm"]);
  assert.deepEqual(m.failed, []);
});

test("F3 un evento de Google basta para que «Hoy» no esté vacío ni muestre «Estás al día»", async () => {
  const { q } = fakeQueries({ googleEvents: async () => [appt("g1", "2026-12-19T01:00:00Z", "/appointments")] });
  const m = await loadToday(ctx(), q);
  assert.equal(m.empty, false);
  assert.equal(m.rows.length, 1);
});

test("F3 si el CRM falla pero Google responde, las citas de Google no esconden el aviso de fallo", async () => {
  const { q } = fakeQueries({
    appointments: async () => {
      throw new Error("db");
    },
    googleEvents: async () => [appt("g1", "2026-12-19T01:00:00Z", "/appointments")],
  });
  const m = await loadToday(ctx(), q);
  assert.deepEqual(m.failed.map((f) => f.source), ["appointment"]);
});

test("F3 los eventos de Google cuentan en «Ver N más»: 7 eventos y, con el tope de 3 filas (crítica F1), dejan 4 por ver", async () => {
  const events = Array.from({ length: 7 }, (_, i) => appt(`g${i}`, `2026-12-18T${String(15 + i).padStart(2, "0")}:00:00Z`, "/appointments"));
  const { q } = fakeQueries({ googleEvents: async () => events });
  const m = await loadToday(ctx(), q);
  assert.equal(m.rows.length, 3);
  assert.deepEqual(m.more.map((x) => [x.source, x.count]), [["appointment", 4]]);
});

test("F3 Google se consulta a la vez que las citas del CRM, no después (el tiempo límite no se suma)", async () => {
  const order: string[] = [];
  const { q } = fakeQueries({
    appointments: async () => {
      order.push("crm-start");
      await new Promise((r) => setTimeout(r, 20));
      order.push("crm-end");
      return { rows: [], total: 0 };
    },
    googleEvents: async () => {
      order.push("google-start");
      return [];
    },
  });
  await loadToday(ctx(), q);
  assert.ok(order.indexOf("google-start") < order.indexOf("crm-end"), `Google empezó tras el CRM: ${order.join(" > ")}`);
});
