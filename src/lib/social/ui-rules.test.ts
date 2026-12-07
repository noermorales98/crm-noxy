import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { mediaTypeLabel, KIND_LABEL, connectNotice, initialPick, pickSelections, pickCount, failureNotice, acceptFor, allowsMany, canDeletePost, networksToDelete, kindForPiece, calendarWindow, cancunDay, canDisconnect, canRetryTarget, captionLimit, composerBlock, filesBlock, monthGrid, moveItem, needsPolling, postBadge, reconnectNeeded, scheduleError, scheduleFrom, targetState, textFor, usageTone } from "./ui-rules.ts";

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

// ───────────── Detalle de errores de Meta ─────────────
const tgt = (o: Record<string, unknown>) => ({ status: "FAILED", error: null, failKind: null, outcomeUnknown: false, nextCheckAt: null, errorDetail: null, ...o }) as never;

test("failureNotice: una cuenta publicada no tiene aviso de fallo", () => {
  assert.equal(failureNotice(tgt({ status: "PUBLISHED" })), null);
  assert.equal(failureNotice(tgt({ status: "PENDING" })), null);
});

test("failureNotice: código 100 sin subcódigo → causa indeterminada, sin culpar a token, bloqueo ni límite", () => {
  const n = failureNotice(tgt({ error: "Meta rechazó la publicación (código 100).", failKind: "PERMANENT", errorDetail: { httpStatus: 400, code: 100, traceId: "AbC123xy" } }));
  assert.match(String(n?.headline), /indetermin/i);
  assert.doesNotMatch(`${n?.headline} ${n?.hint}`, /token|vencid|límite|bloque/i);
  assert.match(String(n?.hint), /AbC123xy/, "ofrece el id de seguimiento para soporte");
});

test("failureNotice: con mensaje de Meta para el usuario lo muestra y sugiere corregir", () => {
  const n = failureNotice(tgt({ error: "Meta rechazó la publicación (código 100, subcódigo 2207026).", failKind: "PERMANENT", errorDetail: { code: 100, subcode: 2207026, userTitle: "Video no admitido", userMsg: "Usa MP4 H.264." } }));
  assert.match(String(n?.headline), /Video no admitido/);
  assert.match(String(n?.hint), /corrige|vuelve a publicar/i);
});

test("failureNotice: la acción depende de la clase del fallo, no de adivinar la causa", () => {
  assert.match(String(failureNotice(tgt({ error: "x", failKind: "RECONNECT", errorDetail: { code: 190, subcode: 463 } }))?.hint), /reconect/i);
  assert.match(String(failureNotice(tgt({ error: "x", failKind: "TRANSIENT", nextCheckAt: "2026-12-10T12:00:00Z", errorDetail: { code: 2, transient: true } }))?.hint), /sola/i);
  assert.match(String(failureNotice(tgt({ error: "x", outcomeUnknown: true, failKind: "UNKNOWN", errorDetail: { code: 1 } }))?.hint), /Revisa en la red/i);
});

test("failureNotice: un error antiguo sin detalle lo dice sin prometer recuperarlo", () => {
  const n = failureNotice(tgt({ error: "Meta rechazó la publicación (código 100).", failKind: "PERMANENT" }));
  assert.equal(n?.headline, "Meta rechazó la publicación (código 100).");
  assert.match(String(n?.hint), /antes de guardar|no se puede recuperar/i);
  assert.deepEqual(n?.rows, []);
});

test("failureNotice: sin detalle y sin ser de Meta, muestra solo el texto guardado", () => {
  const n = failureNotice(tgt({ error: "La red tardó demasiado en procesar el archivo. Vuelve a publicarlo.", failKind: "PERMANENT" }));
  assert.equal(n?.headline, "La red tardó demasiado en procesar el archivo. Vuelve a publicarlo.");
  assert.equal(n?.hint, null);
});

test("failureNotice: las filas del panel técnico solo traen lo presente, con etiquetas claras", () => {
  const n = failureNotice(tgt({ error: "x", failKind: "PERMANENT", errorDetail: { httpStatus: 400, code: 100, subcode: 33, type: "OAuthException", message: "Unsupported", userTitle: "T", userMsg: "M", traceId: "AbC123xy", transient: false } }));
  assert.deepEqual(n?.rows.map((r: { label: string }) => r.label), ["Código", "Subcódigo", "Tipo", "Mensaje de Meta", "Título para el usuario", "Mensaje para el usuario", "ID de seguimiento (fbtrace_id)", "Estado HTTP", "Fallo pasajero"]);
  assert.equal(n?.rows.find((r: { label: string; value: string }) => r.label === "Fallo pasajero")?.value, "No");
  const only = failureNotice(tgt({ error: "x", failKind: "PERMANENT", errorDetail: { code: 100 } }));
  assert.deepEqual(only?.rows, [{ label: "Código", value: "100" }]);
});

type PG = { pageId: string; name: string; facebook: "free" | "here" | "elsewhere"; instagram: { id: string; username: string; state: "free" | "here" | "elsewhere" } | null };
const pages: PG[] = [
  { pageId: "p1", name: "Uno", facebook: "free", instagram: { id: "i1", username: "uno", state: "free" } },
  { pageId: "p2", name: "Dos", facebook: "here", instagram: null },
  { pageId: "p3", name: "Tres", facebook: "elsewhere", instagram: { id: "i3", username: "tres", state: "free" } },
];

test("selector: empieza vacío (se elige a propósito) y las cuentas de otro cliente no se pueden marcar", () => {
  const init = initialPick(pages);
  assert.deepEqual(init.p1, { facebook: false, instagram: false });
  assert.deepEqual(init.p3, { facebook: false, instagram: false }, "la de otro cliente nunca aparece marcada");
  assert.deepEqual(init.p2, { facebook: true, instagram: false }, "lo ya conectado aquí aparece marcado");
});

test("selector: arma las selecciones solo con lo marcado y permitido, y cuenta cuántas son", () => {
  const picked = { p1: { facebook: false, instagram: true }, p2: { facebook: true, instagram: false }, p3: { facebook: true, instagram: true } };
  assert.deepEqual(pickSelections(pages, picked), [{ pageId: "p1", facebook: false, instagram: true }, { pageId: "p2", facebook: true, instagram: false }, { pageId: "p3", facebook: false, instagram: true }]);
  assert.equal(pickCount(pages, picked), 3);
  assert.equal(pickCount(pages, {}), 0);
  assert.deepEqual(pickSelections(pages, {}), []);
});

test("avisos al volver de Meta: cada resultado dice qué pasó y qué hacer", () => {
  assert.equal(connectNotice(new URLSearchParams("")), null);
  assert.match(connectNotice(new URLSearchParams("error=access_denied"))!.text, /cancelaste/i);
  assert.match(connectNotice(new URLSearchParams("error=permissions"))!.text, /permisos/i);
  assert.match(connectNotice(new URLSearchParams("error=no_pages"))!.text, /ninguna página/i);
  assert.match(connectNotice(new URLSearchParams("error=state"))!.text, /venció|otra vez/i);
  assert.match(connectNotice(new URLSearchParams("error=graph"))!.text, /Meta/);
  assert.equal(connectNotice(new URLSearchParams("error=algo-raro"))!.tone, "err");
  assert.ok(!connectNotice(new URLSearchParams("error=<b>x</b>"))!.text.includes("<b>"), "nunca se pinta lo que venga en la URL");
});

// Fase 0 multi-red: una red no encendida nunca hereda reglas de Meta.
// @ts-expect-error node --test carga el .ts directo
import { accountNote, limitOf as limitOfNet, pickableAccounts } from "./ui-rules.ts";

test("limitOf y captionLimit: una red no encendida tiene límite 0 (nunca 2200); Meta igual que antes", () => {
  assert.equal(limitOfNet("INSTAGRAM"), 2200);
  assert.equal(limitOfNet("FACEBOOK"), 63206);
  for (const n of ["TIKTOK", "YOUTUBE", "", "facebook", "XYZ"]) assert.equal(limitOfNet(n), 0, n);
  assert.equal(captionLimit(["FACEBOOK", "TIKTOK"]), 0);
});

test("composerBlock: una cuenta de red no encendida bloquea, en modo igual y en modo distinto", () => {
  const msg = "Red no disponible: quita esa cuenta.";
  assert.equal(composerBlock({ ...base, accountIds: ["a", "t"], networks: ["INSTAGRAM", "TIKTOK"] }), msg);
  assert.equal(composerBlock({ ...base, networks: ["YOUTUBE"] }), msg);
  assert.equal(composerBlock({ ...base, mode: "diff", accountIds: ["a"], networks: ["TIKTOK"], texts: { a: "hola" } }), msg);
});

test("accountNote: Meta conectada igual que hoy; Meta por reconectar; red ajena visible pero inerte", () => {
  assert.deepEqual(accountNote({ network: "INSTAGRAM", status: "CONNECTED" }), { label: null, canReconnect: false, canOpenProfile: true, canPick: true });
  assert.deepEqual(accountNote({ network: "FACEBOOK", status: "RECONNECT_NEEDED" }), { label: null, canReconnect: true, canOpenProfile: true, canPick: false });
  for (const status of ["CONNECTED", "RECONNECT_NEEDED"]) {
    assert.deepEqual(accountNote({ network: "TIKTOK", status }), { label: "Red no disponible", canReconnect: false, canOpenProfile: false, canPick: false });
  }
});

test("pickableAccounts: solo Meta conectada; conserva el orden y no muta", () => {
  const list = [
    { id: "1", network: "TIKTOK", status: "CONNECTED" },
    { id: "2", network: "INSTAGRAM", status: "CONNECTED" },
    { id: "3", network: "FACEBOOK", status: "RECONNECT_NEEDED" },
    { id: "4", network: "FACEBOOK", status: "CONNECTED" },
  ];
  assert.deepEqual(pickableAccounts(list).map((a) => a.id), ["2", "4"]);
  assert.equal(list.length, 4);
});

test("tipos de publicación en palabras claras", () => {
  assert.equal(mediaTypeLabel("CAROUSEL_ALBUM"), "Carrusel");
  assert.equal(mediaTypeLabel("ALBUM"), "Álbum de fotos");
  assert.equal(mediaTypeLabel("photo"), "Foto");
  assert.equal(mediaTypeLabel("NEW_THING"), "New thing");
});
