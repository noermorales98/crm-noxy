import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { notificationIdsSeenAt } from "./notification-seen.ts";
import { SEND_GUARD_MS, deliberateSend, isTeamNotice, noticeLink, parseTeamNotice, sendTeamNotice, teamNoticeAudience, teamNoticeEntity, type NoticeDb, type TeamNotice } from "./team-notice.ts";

type Saved = { id: string; organizationId: string; entityId: string; title: string; body: string; link: string | null; type: string; createdAt: Date };
const NOW = new Date("2026-12-25T12:00:00Z");
const PEOPLE = [
  { userId: "u1", organizationId: "orgA", name: "Noa", email: "noa@a.mx" },
  { userId: "u2", organizationId: "orgA", name: null, email: "luis@a.mx" },
  { userId: "u3", organizationId: "orgB", name: "Bea", email: "bea@b.mx" },
];

function fakeDb(saved: Saved[] = [], race = false) {
  const db = {
    organizationMember: {
      findMany: async ({ where }: { where: { organizationId: string } }) =>
        PEOPLE.filter((p) => p.organizationId === where.organizationId).map((p) => ({ userId: p.userId, user: { name: p.name, email: p.email }, organization: { name: `Org ${where.organizationId}` } })),
    },
    notification: {
      count: async ({ where }: { where: { id?: string; organizationId: string; entityId: string; createdAt?: { gte: Date } } }) =>
        saved.filter((n) => n.organizationId === where.organizationId && n.entityId === where.entityId && (!where.id || n.id === where.id) && (!where.createdAt || n.createdAt >= where.createdAt.gte)).length,
      findFirst: async ({ where }: { where: { id: string; organizationId: string; entityId: string } }) => saved.find((n) => n.id === where.id && n.organizationId === where.organizationId && n.entityId === where.entityId) ?? null,
      create: async ({ data }: { data: Omit<Saved, "createdAt"> }) => {
        // Carrera: la otra petición gana entre la comprobación y el guardado.
        if (race) saved.push({ ...data, createdAt: NOW });
        if (saved.some((n) => n.id === data.id)) throw Object.assign(new Error("duplicado"), { code: "P2002" });
        saved.push({ ...data, createdAt: NOW });
      },
    },
  } as unknown as NoticeDb;
  return { db, saved };
}
const notice = (over: Partial<TeamNotice> = {}): TeamNotice => ({ id: "0b1f6a52-1111-4222-8333-444455556666", title: "Cerramos a las 3", message: "", link: null, organizationId: "orgA", audience: 2, ...over });
const me = { organizationId: "orgA", userId: "u1" };

test("la revisión enseña solo a las personas de la organización abierta", async () => {
  const { db } = fakeDb();
  assert.deepEqual(await teamNoticeAudience(db, "orgA", "u1"), { organizationId: "orgA", organization: "Org orgA", sender: "Noa", people: ["Noa", "luis@a.mx"] });
  assert.equal(await teamNoticeAudience(db, "orgA", "u3"), null, "quien no es del equipo no ve sus nombres");
});

test("sin haber revisado a quién llega, el servidor no envía", () => {
  const base = { id: notice().id, title: "Hola", organizationId: "orgA", audience: 2 };
  assert.equal(parseTeamNotice(base).ok, true);
  for (const missing of ["organizationId", "audience", "id", "title"]) assert.equal(parseTeamNotice({ ...base, [missing]: undefined }).ok, false, missing);
  assert.equal(parseTeamNotice(null).ok, false);
  assert.equal(parseTeamNotice({ ...base, title: "x".repeat(121) }).ok, false);
});

test("quien ya no es del equipo no puede enviar, y nadie envía a otra organización", async () => {
  const { db, saved } = fakeDb();
  const outsider = await sendTeamNotice(db, { organizationId: "orgA", userId: "u3" }, notice(), NOW);
  assert.ok(!outsider.ok && outsider.status === 403);
  const other = await sendTeamNotice(db, { organizationId: "orgB", userId: "u3" }, notice(), NOW);
  assert.ok(!other.ok && other.status === 409);
  assert.equal(saved.length, 0);
});

test("si el equipo cambió desde la revisión, pide revisar otra vez", async () => {
  const { db, saved } = fakeDb();
  const result = await sendTeamNotice(db, me, notice({ audience: 1 }), NOW);
  assert.ok(!result.ok && result.status === 409);
  assert.equal(saved.length, 0);
});

test("guarda un solo aviso, firmado, aunque se pulse dos veces", async () => {
  const { db, saved } = fakeDb();
  assert.deepEqual(await sendTeamNotice(db, me, notice({ message: "Por la fiesta" }), NOW), { ok: true, sent: 2 });
  assert.deepEqual(await sendTeamNotice(db, me, notice({ message: "Por la fiesta" }), NOW), { ok: true, sent: 2 });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].body, "De Noa: Por la fiesta");
  assert.equal(saved[0].organizationId, "orgA");
  const race = fakeDb([], true);
  assert.deepEqual(await sendTeamNotice(race.db, me, notice(), NOW), { ok: true, sent: 2 });
  assert.equal(race.saved.length, 1);
});

test("editar tras un corte no da por enviado el texto nuevo", async () => {
  const { db, saved } = fakeDb();
  await sendTeamNotice(db, me, notice(), NOW);
  for (const edited of [{ title: "Cerramos a las 5" }, { message: "Por la fiesta" }, { link: "/tasks" }]) {
    const result = await sendTeamNotice(db, me, notice(edited), NOW);
    assert.ok(!result.ok && result.status === 409 && result.error.includes("Cerramos a las 3"), JSON.stringify(edited));
  }
  // Repetir el mismo sigue siendo un éxito aunque el equipo haya cambiado entre medias.
  assert.equal((await sendTeamNotice(db, me, notice({ audience: 1 }), NOW)).ok, true);
  assert.equal(saved.length, 1);
});

test("un doble toque en «Revisar aviso» no envía", () => {
  assert.equal(deliberateSend(1000, 1150, 1), false, "segundo toque, contado como nuevo");
  assert.equal(deliberateSend(1000, 1000 + SEND_GUARD_MS, 2), false, "segundo clic de un doble clic lento");
  assert.equal(deliberateSend(1000, 1000 + SEND_GUARD_MS, 1), true);
  assert.equal(deliberateSend(1000, 5000, 0), true, "con el teclado, ya sobre «Enviar»");
});

test("un id que ya existe en otra organización no se da por enviado", async () => {
  const { db } = fakeDb([{ ...notice(), organizationId: "orgB", entityId: teamNoticeEntity("u3"), body: "", type: "x", createdAt: NOW }]);
  const result = await sendTeamNotice(db, me, notice(), NOW);
  assert.ok(!result.ok && result.status === 409);
});

test("frena una ráfaga de avisos", async () => {
  const { db } = fakeDb(Array.from({ length: 5 }, (_, i) => ({ ...notice(), id: `viejo-${i}`, entityId: teamNoticeEntity("u1"), body: "", type: "x", createdAt: NOW })));
  const result = await sendTeamNotice(db, me, notice(), NOW);
  assert.ok(!result.ok && result.status === 429);
});

test("el enlace solo puede ser una pantalla del CRM", () => {
  assert.equal(noticeLink("/contacts/abc"), "/contacts/abc");
  assert.equal(noticeLink("/tasks?task=1"), "/tasks?task=1");
  for (const bad of ["https://malo.mx", "//malo.mx", "/\\malo.mx", "javascript:alert(1)", "/api/contacts", "/x/../api/contacts", "/x/..//malo.mx", "/a b", 3]) assert.equal(noticeLink(bad), null, String(bad));
});

test("abrir la pantalla de un aviso del equipo no lo da por leído para los demás", () => {
  const seen = (entityId: string) => notificationIdsSeenAt([{ id: "n1", type: "NEW_FORM_LEAD", link: "/contacts/1", entityId, isRead: false }], "/contacts/1");
  assert.deepEqual(seen(teamNoticeEntity("u1")), []);
  assert.deepEqual(seen("lead1"), ["n1"]);
  assert.equal(isTeamNotice({ entityId: null }), false);
});

test("contrato: el aviso se revisa antes, el foco cae en «Editar» y solo el botón envía", () => {
  const form = readFileSync(new URL("../components/spotlight/NoticeForm.tsx", import.meta.url), "utf8");
  assert.match(form, /onSubmit=\{review\}/);
  assert.match(form, /reviewing \? editRef\.current : titleRef\.current/);
  assert.equal(form.match(/void send\(\)/g)?.length, 1);
  assert.match(form, /<Button loading=\{sending\} onClick=\{\(event\) => deliberateSend\(shownAt\.current, performance\.now\(\), event\.detail\) && void send\(\)\}>/);
  // En el correo, Intro dentro de un campo no envía.
  const mail = readFileSync(new URL("../components/email/useComposer.tsx", import.meta.url), "utf8");
  assert.match(mail, /e\.key === "Enter" && e\.target instanceof HTMLInputElement\) e\.preventDefault\(\)/);
  // El buscador no llama a ninguna ruta de envío de correo: solo abre el redactor.
  const spotlight = readFileSync(new URL("../components/SpotlightSearch.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(spotlight, /api\/emails/);
});
