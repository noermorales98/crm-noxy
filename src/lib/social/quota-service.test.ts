import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { QuotaService } from "./quota-service.ts";
import type { QuotaTx } from "./quota-service.ts";

const GB = 1024 ** 3;
const gb = (n: number) => Math.round(n * GB);
const MAX = gb(8);
const tick = () => new Promise((r) => setImmediate(r));

type Media = { id: string; organizationId: string; postId: string | null; bytes: number; deletedAt: Date | null; r2Key: string };

function makeTx(s: FakeStore): QuotaTx {
  return {
    async sumBytes(orgId) {
      await tick();
      return s.media.filter((m) => m.organizationId === orgId && m.deletedAt === null).reduce((a, m) => a + m.bytes, 0);
    },
    async retainedBy(orgId) {
      const g = new Map<string | null, number>();
      for (const m of s.media.filter((x) => x.organizationId === orgId && x.deletedAt === null)) g.set(m.postId, (g.get(m.postId) ?? 0) + m.bytes);
      return [...g.entries()].map(([postId, bytes]) => ({ postId, bytes })).sort((a, b) => b.bytes - a.bytes).slice(0, 10);
    },
    async createMedia(i) {
      await tick();
      const id = s.nextId();
      s.media.push({ id, organizationId: i.organizationId, postId: null, bytes: i.bytes, deletedAt: null, r2Key: i.r2Key });
      return { id };
    },
    async markDeleted(orgId, mediaId, at) {
      const m = s.media.find((x) => x.id === mediaId && x.organizationId === orgId);
      if (!m || m.deletedAt) return null;
      m.deletedAt = at;
      return m.bytes;
    },
    async activeThresholds(orgId) {
      if (s.hideActive) return [];
      return s.alerts.filter((a) => a.organizationId === orgId).map((a) => a.threshold as 70 | 85 | 95);
    },
    async insertAlert(orgId, threshold) {
      if (s.alerts.some((a) => a.organizationId === orgId && a.threshold === threshold)) return false;
      s.alerts.push({ organizationId: orgId, threshold });
      return true;
    },
    async deleteAlerts(orgId, thresholds) {
      s.alerts = s.alerts.filter((a) => !(a.organizationId === orgId && thresholds.includes(a.threshold as 70 | 85 | 95)));
    },
  };
}

/** BD simulada: cede el turno entre leer y escribir para que una carrera real se note si falta el bloqueo por organización. */
class FakeStore {
  media: Media[] = [];
  alerts: { organizationId: string; threshold: number }[] = [];
  notifications: { organizationId: string; title: string; body: string; link: string }[] = [];
  failNotify = false;
  private chains = new Map<string, Promise<unknown>>();
  seq = 0;

  hideActive = false;

  async readUsage(orgId: string): Promise<number> {
    await tick();
    return this.media.filter((m) => m.organizationId === orgId && m.deletedAt === null).reduce((a, m) => a + m.bytes, 0);
  }

  async withOrgLock<T>(orgId: string, fn: (tx: QuotaTx) => Promise<T>): Promise<T> {
    const prev = this.chains.get(orgId) ?? Promise.resolve();
    const run = prev.then(() => fn(makeTx(this)));
    this.chains.set(orgId, run.catch(() => undefined));
    return run;
  }
  nextId() {
    return `m${++this.seq}`;
  }
  async notify(n: { organizationId: string; title: string; body: string; link: string }) {
    if (this.failNotify) throw new Error("Valor de enum no válido");
    this.notifications.push(n);
  }
  seed(orgId: string, bytes: number, postId: string | null = null): Media {
    const m = { id: `s${++this.seq}`, organizationId: orgId, postId, bytes, deletedAt: null, r2Key: `seed${this.seq}` };
    this.media.push(m);
    return m;
  }
}

function setup(over: { sendEmail?: (m: { to: string; subject: string; html: string }) => Promise<unknown> } = {}) {
  const store = new FakeStore();
  const emails: { to: string; subject: string; html: string }[] = [];
  const errors: string[] = [];
  const svc = new QuotaService({
    store,
    sendEmail: over.sendEmail ?? (async (m: { to: string; subject: string; html: string }) => void emails.push(m)),
    maxBytes: MAX,
    contactEmail: "info@noxy.digital",
    onError: (where: string) => errors.push(where),
  });
  return { store, svc, emails, errors };
}
const req = (orgId: string, bytes: number, n = 1) => ({ orgId, contentClientId: "c1", r2Key: `social/${orgId}/f${n}.jpg`, url: `https://media.noxthy.co/f${n}.jpg`, contentType: "image/jpeg", bytes });

test("reserva dentro del tope: crea la fila y suma al uso", async () => {
  const { svc, store } = setup();
  const r = await svc.reserve(req("o1", gb(2)));
  assert.equal(r.ok, true);
  assert.equal(store.media.length, 1);
  assert.deepEqual(await svc.getUsage("o1"), { used: gb(2), max: MAX, percent: 25 });
});

test("llegar justo al tope cabe; un byte más no", async () => {
  const { svc, store } = setup();
  store.seed("o1", MAX - 10);
  assert.equal((await svc.reserve(req("o1", 10))).ok, true);
  const r = await svc.reserve(req("o1", 1, 2));
  assert.equal(r.ok, false);
});

test("sobre el tope: no crea nada y devuelve lo libre y quién retiene el espacio", async () => {
  const { svc, store } = setup();
  store.seed("o1", gb(5), "p1");
  store.seed("o1", gb(2.5), null);
  const r = await svc.reserve(req("o1", gb(1)));
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.free, gb(0.5));
  assert.deepEqual(r.retainedBy, [{ postId: "p1", bytes: gb(5) }, { postId: null, bytes: gb(2.5) }]);
  assert.equal(store.media.length, 2, "no se creó ninguna fila");
});

test("dos reservas concurrentes que juntas no caben: solo una pasa", async () => {
  const { svc, store } = setup();
  store.seed("o1", gb(7));
  const [a, b] = await Promise.all([svc.reserve(req("o1", gb(0.6), 1)), svc.reserve(req("o1", gb(0.6), 2))]);
  assert.deepEqual([a.ok, b.ok].sort(), [false, true]);
  assert.ok((await svc.getUsage("o1")).used <= MAX);
});

test("organizaciones aisladas: el uso de una no afecta a otra", async () => {
  const { svc, store } = setup();
  store.seed("o2", gb(7.9));
  assert.equal((await svc.reserve(req("o1", gb(5)))).ok, true);
  assert.equal((await svc.getUsage("o1")).used, gb(5));
});

test("bytes inválidos se rechazan sin tocar la BD", async () => {
  const { svc, store } = setup();
  for (const bad of [0, -5, 1.5, Number.NaN]) await assert.rejects(() => svc.reserve(req("o1", bad)), /bytes/i);
  assert.equal(store.media.length, 0);
});

test("cruzar el 70 % avisa una vez: notificación y correo a CONTACT_EMAIL", async () => {
  const { svc, store, emails } = setup();
  await svc.reserve(req("o1", gb(5.7), 1));
  assert.equal(store.notifications.length, 1);
  assert.match(store.notifications[0].title, /70\s?%/);
  assert.equal(store.notifications[0].link, "/contenido/social");
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, "info@noxy.digital");
  await svc.reserve(req("o1", gb(0.1), 2));
  assert.equal(store.notifications.length, 1, "sigue sobre el 70 pero ya avisó");
  assert.equal(emails.length, 1);
});

test("un salto grande cruza varios umbrales y avisa de cada uno", async () => {
  const { svc, store } = setup();
  await svc.reserve(req("o1", gb(7.7)));
  assert.equal(store.notifications.length, 3);
  assert.deepEqual(store.alerts.map((a) => a.threshold).sort(), [70, 85, 95]);
});

test("aviso único aunque la fila de alerta ya exista (inserción única perdida)", async () => {
  const { svc, store, emails } = setup();
  store.alerts.push({ organizationId: "o1", threshold: 70 });
  const r = await svc.reserve(req("o1", gb(5.8)));
  assert.equal(r.ok, true);
  assert.equal(store.notifications.length, 0);
  assert.equal(emails.length, 0);
});

test("dos reservas concurrentes que cruzan el 70 % avisan una sola vez", async () => {
  const { svc, store, emails } = setup();
  store.seed("o1", gb(4.5));
  await Promise.all([svc.reserve(req("o1", gb(0.7), 1)), svc.reserve(req("o1", gb(0.7), 2))]);
  assert.equal(store.notifications.length, 1);
  assert.equal(emails.length, 1);
});

test("si el correo falla, la reserva sigue y el aviso queda registrado", async () => {
  const { svc, store, errors } = setup({ sendEmail: async () => { throw new Error("SMTP caído"); } });
  const r = await svc.reserve(req("o1", gb(6)));
  assert.equal(r.ok, true);
  assert.equal(store.notifications.length, 1);
  assert.ok(errors.includes("email"));
});

test("si falta el valor del enum (la notificación falla), la reserva sigue y el correo sale", async () => {
  const { svc, store, emails, errors } = setup();
  store.failNotify = true;
  const r = await svc.reserve(req("o1", gb(6)));
  assert.equal(r.ok, true);
  assert.equal(emails.length, 1);
  assert.ok(errors.includes("notification"));
});

test("liberar baja el uso; la alerta se reinicia al bajar 5 puntos bajo el umbral y vuelve a avisar", async () => {
  const { svc, store } = setup();
  const big = await svc.reserve(req("o1", gb(5.8), 1));
  assert.equal(big.ok, true);
  if (!big.ok) return;
  await svc.release("o1", big.mediaId);
  assert.equal((await svc.getUsage("o1")).used, 0);
  assert.deepEqual(store.alerts, [], "alerta del 70 borrada");
  await svc.reserve(req("o1", gb(5.8), 2));
  assert.equal(store.notifications.length, 2, "avisó de nuevo");
});

test("liberar sin bajar 5 puntos bajo el umbral conserva la alerta", async () => {
  const { svc, store } = setup();
  store.seed("o1", gb(6)); // 75 %
  store.alerts.push({ organizationId: "o1", threshold: 70 });
  const r = await svc.reserve(req("o1", gb(0.1), 1)); // 76,25 %
  assert.equal(r.ok, true);
  if (!r.ok) return;
  await svc.release("o1", r.mediaId); // 75 %: sigue por encima de 65
  assert.deepEqual(store.alerts, [{ organizationId: "o1", threshold: 70 }]);
});

test("liberar dos veces la misma fila no resta dos veces", async () => {
  const { svc, store } = setup();
  const a = await svc.reserve(req("o1", gb(1), 1));
  store.seed("o1", gb(1));
  if (!a.ok) return;
  await svc.release("o1", a.mediaId);
  await svc.release("o1", a.mediaId);
  assert.equal((await svc.getUsage("o1")).used, gb(1));
});

test("la inserción única que pierde (otra instancia ya guardó el aviso) no repite notificación ni correo", async () => {
  const { svc, store, emails } = setup();
  store.alerts.push({ organizationId: "o1", threshold: 70 });
  store.hideActive = true; // la lectura previa no la vio: solo la restricción única la detiene
  const r = await svc.reserve(req("o1", gb(5.8)));
  assert.equal(r.ok, true);
  assert.equal(store.notifications.length, 0);
  assert.equal(emails.length, 0);
});

test("liberar un mediaId de otra organización no lo toca ni cambia el uso de ninguna", async () => {
  const { svc, store } = setup();
  const ajena = store.seed("o2", gb(1));
  await svc.release("o1", ajena.id);
  assert.equal(ajena.deletedAt, null);
  assert.equal((await svc.getUsage("o2")).used, gb(1));
});

test("getUsage no toma el bloqueo de la organización (lectura directa)", async () => {
  const { svc, store } = setup();
  store.seed("o1", gb(1));
  let locked = 0;
  const original = store.withOrgLock.bind(store);
  store.withOrgLock = ((org: string, fn: never) => {
    locked++;
    return original(org, fn);
  }) as typeof store.withOrgLock;
  assert.equal((await svc.getUsage("o1")).used, gb(1));
  assert.equal(locked, 0);
});

test("un correo o una notificación colgados no retrasan la respuesta más allá del plazo", async () => {
  const store = new FakeStore();
  const svc = new QuotaService({
    store,
    sendEmail: () => new Promise(() => undefined),
    maxBytes: MAX,
    contactEmail: "info@noxy.digital",
    alertTimeoutMs: 20,
    onError: () => undefined,
  });
  const t0 = Date.now();
  const r = await svc.reserve(req("o1", gb(6)));
  assert.equal(r.ok, true);
  assert.ok(Date.now() - t0 < 1000);
});
