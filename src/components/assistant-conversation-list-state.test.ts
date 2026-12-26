import assert from "node:assert/strict";
import test from "node:test";
import { assistantConversationListReducer, groupConversationsByDay, INITIAL_ASSISTANT_CONVERSATION_LIST_STATE } from "./assistant-conversation-list-state.ts";

const existing = [{ id: "one", title: "Ventas de julio", updatedAt: "2026-07-16" }];

test("first load uses loading without claiming the list is empty", () => {
  assert.deepEqual(INITIAL_ASSISTANT_CONVERSATION_LIST_STATE, {
    status: "loading",
    conversations: [],
    hasSnapshot: false,
  });
});

test("refresh preserves the current conversation snapshot", () => {
  const ready = { status: "ready" as const, conversations: existing, hasSnapshot: true };
  assert.deepEqual(assistantConversationListReducer(ready, { type: "request" }), {
    status: "refreshing",
    conversations: existing,
    hasSnapshot: true,
  });
});

test("refreshing a legitimately empty ready list does not return to initial loading", () => {
  const ready = { status: "ready" as const, conversations: [], hasSnapshot: true };
  assert.deepEqual(assistantConversationListReducer(ready, { type: "request" }), {
    status: "refreshing",
    conversations: [],
    hasSnapshot: true,
  });
});

test("refresh errors preserve the previous snapshot", () => {
  const refreshing = { status: "refreshing" as const, conversations: existing, hasSnapshot: true };
  assert.deepEqual(assistantConversationListReducer(refreshing, { type: "error" }), {
    status: "error",
    conversations: existing,
    hasSnapshot: true,
  });
});

test("successful requests replace the snapshot", () => {
  const next = [{ id: "two", title: "Seguimiento", updatedAt: "2026-07-17" }];
  assert.deepEqual(
    assistantConversationListReducer(INITIAL_ASSISTANT_CONVERSATION_LIST_STATE, {
      type: "success",
      conversations: next,
    }),
    { status: "ready", conversations: next, hasSnapshot: true },
  );
});

test("retrying an initial error returns to loading instead of showing an empty history", () => {
  const failedInitialLoad = {
    status: "error" as const,
    conversations: [],
    hasSnapshot: false,
  };

  assert.deepEqual(assistantConversationListReducer(failedInitialLoad, { type: "request" }), {
    status: "loading",
    conversations: [],
    hasSnapshot: false,
  });
});

test("retrying after a successful empty snapshot remains a background refresh", () => {
  const failedRefresh = {
    status: "error" as const,
    conversations: [],
    hasSnapshot: true,
  };

  assert.deepEqual(assistantConversationListReducer(failedRefresh, { type: "request" }), {
    status: "refreshing",
    conversations: [],
    hasSnapshot: true,
  });
});

test("history groups by local day: Hoy, Ayer, Últimos 7 días and then by month; empty groups are dropped", () => {
  const now = new Date(2026, 10, 6, 15, 30);
  const at = (days: number, hour = 10) => new Date(2026, 10, 6 - days, hour).toISOString();
  const rows = [
    { id: "a", title: "Propuesta de rediseño para Clínica Sanar", updatedAt: at(0, 14) },
    { id: "b", title: "Resumen de tratos de octubre", updatedAt: at(0, 0) },
    { id: "c", title: "Correo de seguimiento a Grupo Ferrer", updatedAt: at(1, 23) },
    { id: "d", title: "Ideas de contenido para noviembre", updatedAt: at(3) },
    { id: "e", title: "Cotización de landing para Café Altura", updatedAt: at(6) },
    { id: "f", title: "Agenda de la semana del 2 de noviembre", updatedAt: at(7) },
    { id: "g", title: "Plan de octubre", updatedAt: at(30) },
  ];
  const groups = groupConversationsByDay(rows, now);
  assert.deepEqual(groups.map((g: { label: string; conversations: { id: string }[] }) => [g.label, g.conversations.map((c) => c.id)]), [
    ["Hoy", ["a", "b"]],
    ["Ayer", ["c"]],
    ["Últimos 7 días", ["d", "e", "f"]],
    ["Octubre", ["g"]],
  ]);
  const total = groups.reduce((sum: number, g: { conversations: unknown[] }) => sum + g.conversations.length, 0);
  assert.equal(total, rows.length, "every conversation lands in exactly one group");
  assert.deepEqual(groupConversationsByDay([], now), []);
});

test("splitPinned separa los fijados, conserva el orden e ignora ids que ya no existen", async () => {
  const { splitPinned } = await import("./assistant-conversation-list-state.ts");
  const list = [
    { id: "a", title: "A", updatedAt: "2026-01-03" },
    { id: "b", title: "B", updatedAt: "2026-01-02" },
    { id: "c", title: "C", updatedAt: "2026-01-01" },
  ];
  const out = splitPinned(list, ["c", "zzz", "a"]);
  assert.deepEqual(out.pinned.map((x: { id: string }) => x.id), ["a", "c"]);
  assert.deepEqual(out.rest.map((x: { id: string }) => x.id), ["b"]);
});

test("buscar mira título y agente sin acentos, y suma lo que el servidor halló en los mensajes", async () => {
  const { filterConversations } = await import("./assistant-conversation-list-state.ts");
  const list = [
    { id: "a", title: "Cotización de Café Altura", updatedAt: "2026-01-03", agentId: "cotizaciones" },
    { id: "b", title: "Qué citas tengo mañana", updatedAt: "2026-01-02", agentId: "agenda" },
    { id: "c", title: "Otra cosa", updatedAt: "2026-01-01" },
  ];
  const agent = (c: { agentId?: string | null }) => (c.agentId === "agenda" ? "Sunny Agenda" : "");
  const ids = (q: string, content: string[] = []) => filterConversations(list, q, agent, content).map((c) => c.id);
  assert.deepEqual(ids("cafe cotizacion"), ["a"]);
  assert.deepEqual(ids("sunny"), ["b"]);
  assert.deepEqual(ids("ferrer", ["c", "de-otra-persona"]), ["c"]);
  assert.deepEqual(ids("ferrer"), []);
  assert.deepEqual(ids("  "), ["a", "b", "c"]);
});

test("los chats viejos se agrupan por mes, con el año si es otro; los nombres repetidos llevan fecha", async () => {
  const { groupConversationsByDay: group, repeatedTitles, scheduledTitle, shortWhen } = await import("./assistant-conversation-list-state.ts");
  const now = new Date(2026, 1, 20, 12);
  const list = [
    { id: "a", title: "Mi día", updatedAt: new Date(2026, 0, 9).toISOString() },
    { id: "b", title: "mi dia ", updatedAt: new Date(2025, 11, 30).toISOString() },
    { id: "c", title: "Otro", updatedAt: "no es fecha" },
  ];
  assert.deepEqual(group(list, now).map((g) => g.label), ["Enero", "Diciembre 2025", "Sin fecha"]);
  assert.deepEqual([...repeatedTitles(list)], ["a", "b"]);
  assert.equal(shortWhen(list[1].updatedAt, now), "30 dic");
  assert.equal(shortWhen(new Date(2026, 1, 20, 9, 5).toISOString(), now), "9:05");
  assert.equal(shortWhen("x", now), "");
  assert.deepEqual(scheduledTitle("⏰ Resumen del lunes"), { scheduled: true, title: "Resumen del lunes" });
  assert.deepEqual(scheduledTitle("Resumen"), { scheduled: false, title: "Resumen" });
});
