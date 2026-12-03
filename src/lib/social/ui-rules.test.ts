import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { calendarWindow, cancunDay, canDisconnect, captionLimit, composerBlock, monthGrid, postBadge, scheduleError, scheduleFrom, textFor, usageTone } from "./ui-rules.ts";

const NOW = new Date("2026-12-03T17:00:00Z"); // 12:00 en Cancún (UTC−5)

test("solo propietario y administrador ven «Desconectar y borrar datos»", () => {
  assert.equal(canDisconnect("OWNER"), true);
  assert.equal(canDisconnect("ADMIN"), true);
  for (const r of ["MEMBER", "", undefined, null, "owner"]) assert.equal(canDisconnect(r as string), false, String(r));
});

test("el límite de caracteres es el de la red más estricta elegida", () => {
  assert.equal(captionLimit(["INSTAGRAM"]), 2200);
  assert.equal(captionLimit(["FACEBOOK"]), 63206);
  assert.equal(captionLimit(["FACEBOOK", "INSTAGRAM"]), 2200);
  assert.equal(captionLimit([]), 0);
});

test("fecha y hora se interpretan en Cancún (UTC−5)", () => {
  assert.equal(scheduleFrom("2026-12-18", "09:30")!.toISOString(), "2026-12-18T14:30:00.000Z");
  assert.equal(scheduleFrom("", "09:30"), null);
  assert.equal(scheduleFrom("2026-12-18", ""), null);
  assert.equal(scheduleFrom("2026-13-40", "09:30"), null);
});

test("programar: pasada o ahora → error; más de 60 días → error; entre medias → ok", () => {
  assert.match(scheduleError(new Date(NOW.getTime() - 1), NOW) ?? "", /futuras/);
  assert.match(scheduleError(NOW, NOW) ?? "", /futuras/);
  assert.equal(scheduleError(new Date(NOW.getTime() + 60_000), NOW), null);
  assert.equal(scheduleError(new Date(NOW.getTime() + 60 * 86400_000), NOW), null);
  assert.match(scheduleError(new Date(NOW.getTime() + 60 * 86400_000 + 1), NOW) ?? "", /60 días/);
});

const base = { hasImage: true, accountIds: ["a"], networks: ["INSTAGRAM"], mode: "same" as const, text: "hola", texts: {} as Record<string, string>, when: "now" as const, scheduledAt: null as Date | null, now: NOW, busy: false };

test("composerBlock: devuelve el motivo que impide publicar, o null", () => {
  assert.equal(composerBlock(base), null);
  assert.match(composerBlock({ ...base, hasImage: false }) ?? "", /imagen/i);
  assert.match(composerBlock({ ...base, accountIds: [], networks: [] }) ?? "", /cuenta/i);
  assert.match(composerBlock({ ...base, text: "   " }) ?? "", /texto/i);
  assert.match(composerBlock({ ...base, text: "x".repeat(2201) }) ?? "", /2\.200|límite/i);
  assert.equal(composerBlock({ ...base, busy: true }) !== null, true, "doble clic: ocupado");
});

test("composerBlock: texto distinto por red exige texto en cada red y respeta el límite de cada una", () => {
  const two = { ...base, accountIds: ["ig", "fb"], networks: ["INSTAGRAM", "FACEBOOK"], mode: "diff" as const };
  assert.match(composerBlock({ ...two, texts: { ig: "a" } }) ?? "", /texto/i);
  assert.equal(composerBlock({ ...two, texts: { ig: "a", fb: "b".repeat(5000) } }), null, "Facebook admite más que Instagram");
  assert.match(composerBlock({ ...two, texts: { ig: "a".repeat(2201), fb: "b" } }) ?? "", /Instagram/);
});

test("composerBlock: al programar exige una fecha válida", () => {
  assert.match(composerBlock({ ...base, when: "later", scheduledAt: null }) ?? "", /fecha/i);
  assert.match(composerBlock({ ...base, when: "later", scheduledAt: new Date(NOW.getTime() - 1000) }) ?? "", /futuras/);
  assert.equal(composerBlock({ ...base, when: "later", scheduledAt: new Date(NOW.getTime() + 3600_000) }), null);
});

test("textFor: el texto base o el propio de cada red; vacío propio cae al base", () => {
  assert.equal(textFor("same", "base", {}, "ig"), "base");
  assert.equal(textFor("diff", "base", { ig: "mío" }, "ig"), "mío");
  assert.equal(textFor("diff", "base", { ig: "  " }, "ig"), "base");
});

test("etiquetas de estado de la publicación", () => {
  assert.deepEqual(postBadge("PUBLISHED"), { tone: "ok", label: "Publicada" });
  assert.deepEqual(postBadge("PARTIAL"), { tone: "warn", label: "Parcial" });
  assert.deepEqual(postBadge("FAILED"), { tone: "err", label: "Falló" });
  assert.deepEqual(postBadge("SCHEDULED"), { tone: "info", label: "Programada" });
  assert.deepEqual(postBadge("PUBLISHING"), { tone: "info", label: "Publicando" });
  assert.deepEqual(postBadge("DRAFT"), { tone: "idle", label: "Borrador" });
});

test("el medidor de espacio cambia de tono al 70, 85 y 95 %", () => {
  assert.equal(usageTone(0), "ok");
  assert.equal(usageTone(69.9), "ok");
  assert.equal(usageTone(70), "warn");
  assert.equal(usageTone(85), "high");
  assert.equal(usageTone(95), "danger");
});

test("ventana del calendario: el mes completo en hora de Cancún", () => {
  const w = calendarWindow(2026, 11); // diciembre (mes 0-11)
  assert.equal(w.from, "2026-12-01T05:00:00.000Z");
  assert.equal(w.to, "2027-01-01T05:00:00.000Z");
});

test("cuadrícula del mes: semanas completas que empiezan en lunes, con días de relleno", () => {
  const g = monthGrid(2026, 11); // dic 2026 empieza en martes
  assert.equal(g.length % 7, 0);
  assert.equal(g[0].inMonth, false);
  assert.equal(g[1].day, 1);
  assert.equal(g[1].inMonth, true);
  assert.equal(g.filter((c: { inMonth: boolean }) => c.inMonth).length, 31);
  assert.equal(g[1].key, "2026-12-01");
});

test("un instante cae en el día de Cancún, no en el de UTC", () => {
  assert.equal(cancunDay("2026-12-18T03:30:00.000Z"), "2026-12-17"); // 22:30 del 17 en Cancún
  assert.equal(cancunDay("2026-12-18T14:30:00.000Z"), "2026-12-18");
});
