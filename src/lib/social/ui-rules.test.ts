import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { KIND_LABEL, acceptFor, allowsMany, canDeletePost, networksToDelete, kindForPiece, calendarWindow, cancunDay, canDisconnect, canRetryTarget, captionLimit, composerBlock, filesBlock, monthGrid, moveItem, needsPolling, postBadge, reconnectNeeded, scheduleError, scheduleFrom, targetState, textFor, usageTone } from "./ui-rules.ts";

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

// ───────────── Fase 2: tipos, estados y reconexión (T115) ─────────────
test("tipos de publicación: solo la Publicación admite varias imágenes; cada tipo pide su clase de archivo", () => {
  assert.equal(allowsMany("POST"), true);
  assert.equal(allowsMany("REEL"), false);
  assert.equal(allowsMany("STORY"), false);
  assert.match(acceptFor("POST"), /image\/jpeg/);
  assert.doesNotMatch(acceptFor("POST"), /video/);
  assert.match(acceptFor("REEL"), /video\/mp4/);
  assert.doesNotMatch(acceptFor("REEL"), /image/);
  assert.match(acceptFor("STORY"), /image\/jpeg/);
  assert.match(acceptFor("STORY"), /video\/mp4/);
  assert.equal(KIND_LABEL.REEL, "Reel");
});

test("composerBlock pide el archivo que corresponde al tipo", () => {
  const base = { hasImage: false, accountIds: ["a"], networks: ["INSTAGRAM"], mode: "same" as const, text: "x", texts: {}, when: "now" as const, scheduledAt: null, now: new Date(), busy: false };
  assert.match(String(composerBlock({ ...base, kind: "POST" })), /imagen/i);
  assert.match(String(composerBlock({ ...base, kind: "REEL" })), /video/i);
  assert.match(String(composerBlock({ ...base, kind: "STORY" })), /imagen o un video/i);
  assert.match(String(composerBlock(base)), /imagen/i, "sin tipo se comporta como en la fase 1");
  assert.equal(composerBlock({ ...base, hasImage: true, kind: "REEL" }), null);
});

test("composerBlock: una publicación subiendo archivos bloquea el botón", () => {
  const r = composerBlock({ hasImage: true, accountIds: ["a"], networks: ["INSTAGRAM"], mode: "same", text: "x", texts: {}, when: "now", scheduledAt: null, now: new Date(), busy: true });
  assert.match(String(r), /Publicando/);
});

test("postBadge: «Procesando» tiene su propia etiqueta", () => {
  assert.deepEqual(postBadge("PROCESSING"), { tone: "info", label: "Procesando" });
  assert.equal(postBadge("PUBLISHING").label, "Publicando");
});

test("targetState: cada estado de una cuenta se explica en una palabra y un tono", () => {
  const t = (o: Record<string, unknown>) => targetState({ status: "PENDING", outcomeUnknown: false, error: null, failKind: null, nextCheckAt: null, ...o } as never);
  assert.deepEqual(t({ status: "PUBLISHED" }), { tone: "ok", label: "Publicada" });
  assert.deepEqual(t({ status: "PROCESSING" }), { tone: "info", label: "Procesando" });
  assert.deepEqual(t({ status: "CLAIMED" }), { tone: "info", label: "Publicando" });
  assert.deepEqual(t({ status: "FAILED", failKind: "RECONNECT" }), { tone: "warn", label: "Reconectar" });
  assert.deepEqual(t({ status: "FAILED", outcomeUnknown: true, failKind: "UNKNOWN" }), { tone: "warn", label: "Sin confirmar" });
  assert.deepEqual(t({ status: "FAILED", failKind: "TRANSIENT", nextCheckAt: "2026-12-10T12:05:00Z" }), { tone: "info", label: "Reintentará" });
  assert.deepEqual(t({ status: "FAILED", failKind: "PERMANENT" }), { tone: "err", label: "Falló" });
  assert.deepEqual(t({ status: "FAILED", failKind: "TRANSIENT", nextCheckAt: null }), { tone: "err", label: "Falló" });
  assert.deepEqual(t({ status: "PENDING", error: "algo" }), { tone: "warn", label: "Pendiente" });
});

test("canRetryTarget: solo lo fallido o pendiente, nunca lo que la red procesa ni lo que se reintenta solo", () => {
  const t = (o: Record<string, unknown>) => canRetryTarget({ status: "FAILED", failKind: null, nextCheckAt: null, ...o } as never, "FAILED");
  assert.equal(t({}), true);
  assert.equal(t({ status: "PROCESSING" }), false);
  assert.equal(t({ status: "CLAIMED" }), false);
  assert.equal(t({ failKind: "TRANSIENT", nextCheckAt: "2026-12-10T12:05:00Z" }), false, "ya tiene un reintento automático");
  assert.equal(canRetryTarget({ status: "FAILED", failKind: null, nextCheckAt: null } as never, "SCHEDULED"), false);
});

test("reconnectNeeded: cuentas del cliente que piden reconectar", () => {
  const list = [
    { id: "a", status: "CONNECTED" }, { id: "b", status: "RECONNECT_NEEDED" }, { id: "c", status: "DISCONNECTED" },
  ] as never[];
  assert.deepEqual(reconnectNeeded(list).map((a: { id: string }) => a.id), ["b"]);
});

test("needsPolling: se refresca solo mientras haya algo procesando o con reintento pendiente", () => {
  assert.equal(needsPolling([{ status: "PROCESSING" }] as never), true);
  assert.equal(needsPolling([{ status: "PUBLISHING" }] as never), true);
  assert.equal(needsPolling([{ status: "PUBLISHED" }, { status: "FAILED" }, { status: "SCHEDULED" }] as never), false);
  assert.equal(needsPolling([]), false);
});

test("moveItem: reordena sin mutar y respeta los bordes", () => {
  const a = ["x", "y", "z"];
  assert.deepEqual(moveItem(a, 0, 1), ["y", "x", "z"]);
  assert.deepEqual(moveItem(a, 2, -1), ["x", "z", "y"]);
  assert.deepEqual(moveItem(a, 0, -1), ["x", "y", "z"]);
  assert.deepEqual(moveItem(a, 2, 1), ["x", "y", "z"]);
  assert.deepEqual(a, ["x", "y", "z"]);
});

test("filesBlock: el límite de archivos por tipo y el aviso de qué hacer", () => {
  assert.equal(filesBlock("POST", 10), null);
  assert.match(String(filesBlock("POST", 11)), /10/);
  assert.equal(filesBlock("REEL", 1), null);
  assert.match(String(filesBlock("REEL", 2)), /un solo|exactamente|1/i);
  assert.match(String(filesBlock("STORY", 2)), /un solo|exactamente|1/i);
});

test("kindForPiece: el tipo de la pieza del calendario sugiere el tipo de publicación", () => {
  assert.equal(kindForPiece("reel"), "REEL");
  assert.equal(kindForPiece("video"), "REEL");
  assert.equal(kindForPiece("historia"), "STORY");
  for (const t of ["flyer", "entrega", "edicion", "", "otro"]) assert.equal(kindForPiece(t), "POST", t);
});

test("canDeletePost: no mientras se publica o la red procesa", () => {
  for (const s of ["PUBLISHED", "PARTIAL", "FAILED", "DRAFT"]) assert.equal(canDeletePost(s), true, s);
  for (const s of ["PUBLISHING", "PROCESSING", "SCHEDULED"]) assert.equal(canDeletePost(s), false, s);
});

test("networksToDelete: las redes donde sí quedó publicada, sin repetir y en orden", () => {
  const t = (status: string, network: string) => ({ status, account: { network } });
  assert.deepEqual(networksToDelete([t("PUBLISHED", "INSTAGRAM"), t("FAILED", "FACEBOOK"), t("PUBLISHED", "FACEBOOK"), t("PUBLISHED", "INSTAGRAM")] as never), ["FACEBOOK", "INSTAGRAM"]);
  assert.deepEqual(networksToDelete([t("FAILED", "FACEBOOK")] as never), []);
});
