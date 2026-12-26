// Calcula las series del asistente con los datos de UNA organización. Recibe la base como argumento para poder probar
// que cada consulta lleva `organizationId` (assistant-dataset-loader.test.ts). La Bóveda no está ni debe estar aquí.
import type { PrismaClient } from "@prisma/client";
import { canSeeDataset, DATASET_IDS, DATASETS, figureLine, type ChartData, type ChartPoint, type DatasetId, type Viewer } from "./assistant-datasets.ts";
import { effectiveDealValue, type Money } from "./deal-sales.ts";
import { formatMoneyMap } from "./money-format.ts";
import { monthKeyInZone, monthKeysBetween, monthStartUtc, nextMonthKey, parseMonthKey, previousMonthKey, type MonthMetrics } from "./month-close.ts";
import { effectivePaymentStatus } from "./payment-status.ts";
import { quoteReceipts } from "./quote-sales.ts";
import { taskDayKey, taskDueChip } from "./task-due.ts";

export type DatasetDb = Pick<PrismaClient, "deal" | "stage" | "monthlySnapshot" | "payment" | "quote" | "client" | "clientPayment" | "contact" | "task" | "project" | "appointment" | "contentItem" | "video">;
export type DatasetScope = { orgId: string; userId: string; timeZone: string; now: Date };

type Body = Pick<ChartData, "points" | "scope" | "unit"> & Partial<Pick<ChartData, "currency" | "headline" | "note">>;
type Loader = (db: DatasetDb, s: DatasetScope) => Promise<Body>;

const MONTHS = 6;
const TOP = 8;
const SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const monthLabel = (key: string) => SHORT[(parseMonthKey(key)?.month ?? 1) - 1];
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-MX")} ${n === 1 ? one : many}`;
/** El importe de apoyo, o nada si es cero: «$0» en cada mes vacío era ruido en el gráfico y en la respuesta. */
const moneyDetail = (money: Money): string | undefined => (Object.values(money).some((n) => n !== 0) ? formatMoneyMap(money) : undefined);
const add = (bucket: Money, currency: string, amount: number) => { bucket[currency] = (bucket[currency] ?? 0) + amount; };

/** Los últimos seis meses, el actual incluido, en la zona de la organización. */
function months({ now, timeZone }: DatasetScope): { keys: string[]; from: Date } {
  const last = monthKeyInZone(now, timeZone);
  let first = last;
  for (let i = 1; i < MONTHS; i++) first = previousMonthKey(first);
  return { keys: monthKeysBetween(first, last), from: monthStartUtc(first, timeZone) };
}

/** Los más grandes y el resto junto en «Otros»: el total no cambia. */
export function topWithRest(points: ChartPoint[], max = TOP): ChartPoint[] {
  const sorted = [...points].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  if (sorted.length <= max) return sorted;
  const rest = sorted.slice(max - 1);
  return [...sorted.slice(0, max - 1), { label: `Otros (${rest.length})`, value: rest.reduce((sum, p) => sum + (p.value ?? 0), 0) }];
}

/** Cierre de cada mes: la foto guardada si existe (es la que enseña el historial de ventas); si no, los datos vivos. */
async function salesByMonth(db: DatasetDb, s: DatasetScope) {
  const { keys, from } = months(s);
  const currentKey = keys[keys.length - 1];
  const years = [...new Set(keys.map((k) => parseMonthKey(k)!.year))];
  const [snapshots, won, lost] = await Promise.all([
    db.monthlySnapshot.findMany({ where: { organizationId: s.orgId, year: { in: years } }, select: { year: true, month: true, metrics: true } }),
    db.deal.findMany({
      where: { organizationId: s.orgId, stage: { isWon: true }, OR: [{ wonAt: { gte: from } }, { wonAt: null, updatedAt: { gte: from } }] },
      select: { value: true, currency: true, wonAt: true, updatedAt: true, quotes: { select: { status: true, total: true, currency: true } } },
    }),
    db.deal.findMany({ where: { organizationId: s.orgId, stage: { isLost: true }, OR: [{ lostAt: { gte: from } }, { lostAt: null }] }, select: { lostAt: true } }),
  ]);
  const rows = new Map(keys.map((key) => [key, { won: 0, lost: 0, money: {} as Money }]));
  for (const d of won) {
    const row = rows.get(monthKeyInZone(d.wonAt ?? d.updatedAt, s.timeZone));
    if (!row) continue;
    const { amount, currency } = effectiveDealValue(d);
    row.won++;
    add(row.money, currency, amount);
  }
  for (const d of lost) if (d.lostAt) { const row = rows.get(monthKeyInZone(d.lostAt, s.timeZone)); if (row) row.lost++; }
  for (const snap of snapshots) {
    const key = `${snap.year}-${String(snap.month).padStart(2, "0")}`;
    const m = snap.metrics as unknown as Partial<MonthMetrics> | null;
    if (key === currentKey || !rows.has(key) || typeof m?.won?.count !== "number") continue;
    rows.set(key, { won: m.won.count, lost: m.lost?.count ?? 0, money: m.won.byCurrency ?? {} });
  }
  return { rows: keys.map((key) => ({ key, ...rows.get(key)! })), undatedLost: lost.filter((d) => !d.lostAt).length };
}

const SIX = "Últimos 6 meses, el actual incluido";
const QUOTE_LABEL: Record<string, string> = { BORRADOR: "Borrador", ENVIADA: "Enviada", ACEPTADA: "Aceptada", PARCIAL: "Pago parcial", PAGADA: "Pagada", VENCIDA: "Vencida", RECHAZADA: "Rechazada" };
const CONTENT_LABEL: Record<string, string> = { pendiente: "Pendiente", en_edicion: "En edición", editado: "Editado", aprobado: "Aprobado", subido: "Subido" };
const APPT_LABEL: Record<string, string> = { SCHEDULED: "Por confirmar", PENDING: "Por confirmar", CONFIRMED: "Confirmada", COMPLETED: "Completada", CANCELLED: "Cancelada", NO_SHOW: "No asistió" };
const PAY_LABEL: Record<string, string> = { RECIBIDO: "Cobrada", PENDIENTE: "Pendiente", VENCIDO: "Vencida" };

const LOADERS: Record<DatasetId, Loader> = {
  async pipeline_etapas(db, { orgId }) {
    const [stages, deals] = await Promise.all([
      db.stage.findMany({ where: { pipeline: { organizationId: orgId }, isWon: false, isLost: false }, orderBy: { order: "asc" }, select: { id: true, name: true, order: true } }),
      db.deal.findMany({ where: { organizationId: orgId, isArchived: false, stage: { isWon: false, isLost: false } }, select: { value: true, currency: true, stageId: true } }),
    ]);
    // Etapas con el mismo nombre en varios pipelines se suman: la pregunta es «cuántos hay en Propuesta».
    const byName = new Map<string, { count: number; money: Money }>();
    const nameOf = new Map(stages.map((st) => [st.id, st.name.trim()]));
    for (const st of stages) if (!byName.has(st.name.trim())) byName.set(st.name.trim(), { count: 0, money: {} });
    const total: Money = {};
    for (const d of deals) {
      const row = byName.get(nameOf.get(d.stageId) ?? "");
      if (!row) continue;
      row.count++;
      add(row.money, d.currency, d.value ?? 0);
      add(total, d.currency, d.value ?? 0);
    }
    return { unit: "cantidad", scope: "Ahora, todos los pipelines", points: [...byName].map(([label, r]) => ({ label, value: r.count, detail: moneyDetail(r.money) })), headline: { value: String(deals.length), label: "Deals abiertos" }, note: `Valor abierto: ${formatMoneyMap(total)}` };
  },
  async ventas_mes(db, s) {
    const { rows } = await salesByMonth(db, s);
    const now = rows[rows.length - 1];
    return { unit: "cantidad", scope: SIX, points: rows.map((r) => ({ label: monthLabel(r.key), value: r.won, detail: moneyDetail(r.money) })), headline: { value: String(now.won), label: "Ganadas este mes" } };
  },
  async tasa_cierre(db, s) {
    const { rows, undatedLost } = await salesByMonth(db, s);
    const won = rows.reduce((n, r) => n + r.won, 0);
    const closed = rows.reduce((n, r) => n + r.won + r.lost, 0);
    return {
      unit: "porcentaje",
      scope: SIX,
      points: rows.map((r) => ({ label: monthLabel(r.key), value: r.won + r.lost ? Math.round((r.won / (r.won + r.lost)) * 100) : null, detail: r.won + r.lost ? `${r.won} de ${r.won + r.lost}` : "sin cierres" })),
      headline: closed ? { value: `${Math.round((won / closed) * 100)} %`, label: "Tasa del periodo" } : undefined,
      // Un perdido sin fecha no cabe en ningún mes. Callarlo hacía leer «100 %» como si no se perdiera nada.
      note: `Ganados entre ganados y perdidos con fecha.${undatedLost ? ` ${plural(undatedLost, "deal perdido no tiene fecha y no cuenta", "deals perdidos no tienen fecha y no cuentan")}: la tasa real puede ser menor.` : ""}`,
    };
  },
  async cobros_mes(db, s) {
    const { keys, from } = months(s);
    const [payments, quotes] = await Promise.all([
      db.payment.findMany({ where: { organizationId: s.orgId, status: "RECIBIDO", receivedAt: { gte: from } }, select: { amount: true, currency: true, receivedAt: true } }),
      db.quote.findMany({
        where: { organizationId: s.orgId, OR: [{ paidAt: { gte: from } }, { depositPaidAt: { gte: from } }, { finalPaidAt: { gte: from } }] },
        select: { total: true, currency: true, splitPayment: true, depositPercent: true, acceptedAt: true, paidAt: true, depositPaidAt: true, finalPaidAt: true },
      }),
    ]);
    const rows = new Map(keys.map((k) => [k, {} as Money]));
    const uses: Money = {};
    const receipts = [...payments.flatMap((p) => (p.receivedAt ? [{ amount: p.amount, currency: p.currency, at: p.receivedAt }] : [])), ...quotes.flatMap(quoteReceipts)];
    for (const r of receipts) {
      const bucket = rows.get(monthKeyInZone(r.at, s.timeZone));
      if (!bucket) continue;
      add(bucket, r.currency, r.amount);
      add(uses, r.currency, 1);
    }
    // Una sola moneda por gráfico (no hay tipo de cambio que las junte): la que más cobros tiene. Las demás se nombran.
    const currency = Object.entries(uses).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "MXN";
    const others: Money = {};
    for (const b of rows.values()) for (const [c, n] of Object.entries(b)) if (c !== currency) add(others, c, n);
    const values = keys.map((k) => rows.get(k)![currency] ?? 0);
    return {
      unit: "dinero",
      currency,
      scope: SIX,
      points: keys.map((k, i) => ({ label: monthLabel(k), value: values[i] })),
      headline: { value: formatMoneyMap({ [currency]: values.reduce((a, b) => a + b, 0) }), label: "Cobrado en el periodo" },
      note: `Pagos de deals y cotizaciones; no incluye cuotas mensuales.${Object.keys(others).length ? ` Aparte: ${formatMoneyMap(others)}.` : ""}`,
    };
  },
  async cotizaciones_estado(db, { orgId }) {
    const groups = await db.quote.groupBy({ by: ["status", "currency"], where: { organizationId: orgId }, _count: { _all: true }, _sum: { total: true } });
    const rows = new Map<string, { count: number; money: Money }>();
    for (const g of groups) {
      const row = rows.get(g.status) ?? { count: 0, money: {} };
      row.count += g._count._all;
      add(row.money, g.currency, g._sum.total ?? 0);
      rows.set(g.status, row);
    }
    const total = [...rows.values()].reduce((n, r) => n + r.count, 0);
    return { unit: "cantidad", scope: "Todas las cotizaciones", points: Object.keys(QUOTE_LABEL).filter((k) => rows.has(k)).map((k) => ({ label: QUOTE_LABEL[k], value: rows.get(k)!.count, detail: formatMoneyMap(rows.get(k)!.money) })), headline: { value: String(total), label: total === 1 ? "Cotización" : "Cotizaciones" } };
  },
  async cuotas_mes(db, s) {
    const { year, month } = parseMonthKey(monthKeyInZone(s.now, s.timeZone))!;
    const [clients, payments] = await Promise.all([
      db.client.findMany({ where: { organizationId: s.orgId, isActive: true, listedInClients: true }, select: { id: true } }),
      db.clientPayment.findMany({ where: { organizationId: s.orgId, year, month, status: { not: "CANCELADO" } }, select: { clientId: true, amount: true, currency: true, status: true, dueDate: true } }),
    ]);
    const rows = new Map<string, { count: number; money: Money }>();
    for (const p of payments) {
      const key = effectivePaymentStatus(p, s.now, s.timeZone);
      const row = rows.get(key) ?? { count: 0, money: {} };
      row.count++;
      add(row.money, p.currency, p.amount);
      rows.set(key, row);
    }
    const seen = new Set(payments.map((p) => p.clientId));
    const missing = clients.filter((c) => !seen.has(c.id)).length;
    const points: ChartPoint[] = ["RECIBIDO", "PENDIENTE", "VENCIDO"].filter((k) => rows.has(k)).map((k) => ({ label: PAY_LABEL[k], value: rows.get(k)!.count, detail: formatMoneyMap(rows.get(k)!.money) }));
    if (missing) points.push({ label: "Sin registrar", value: missing });
    const total = points.reduce((n, p) => n + (p.value ?? 0), 0);
    return { unit: "cantidad", scope: `${SHORT[month - 1]} ${year}`, points, headline: total ? { value: `${rows.get("RECIBIDO")?.count ?? 0} de ${total}`, label: "Cuotas cobradas" } : undefined, note: missing ? "«Sin registrar» son clientes activos sin cobro de este mes en el CRM." : undefined };
  },
  async contactos_mes(db, s) {
    const { keys, from } = months(s);
    const contacts = await db.contact.findMany({ where: { organizationId: s.orgId, createdAt: { gte: from }, ...visibleContact }, select: { createdAt: true } });
    const rows = new Map(keys.map((k) => [k, 0]));
    for (const c of contacts) { const k = monthKeyInZone(c.createdAt, s.timeZone); if (rows.has(k)) rows.set(k, rows.get(k)! + 1); }
    const values = keys.map((k) => rows.get(k)!);
    return { unit: "cantidad", scope: SIX, points: keys.map((k, i) => ({ label: monthLabel(k), value: values[i] })), headline: { value: String(values[values.length - 1]), label: "Nuevos este mes" } };
  },
  async contactos_origen(db, { orgId }) {
    const groups = await db.contact.groupBy({ by: ["source"], where: { organizationId: orgId, ...visibleContact }, _count: { _all: true } });
    const total = groups.reduce((n, g) => n + g._count._all, 0);
    // «Sin origen» puede venir como null o como texto vacío: es una sola fila.
    const rows = new Map<string, number>();
    for (const g of groups) { const k = g.source?.trim() || "Sin origen"; rows.set(k, (rows.get(k) ?? 0) + g._count._all); }
    return { unit: "cantidad", scope: "Todos los contactos", points: topWithRest([...rows].map(([label, value]) => ({ label, value })), 6), headline: { value: total.toLocaleString("es-MX"), label: total === 1 ? "Contacto" : "Contactos" } };
  },
  async tareas_vencimiento(db, s) {
    const tasks = await db.task.findMany({ where: { organizationId: s.orgId, assignedToId: s.userId, isCompleted: false }, select: { dueDate: true } });
    const today = taskDayKey(s.now, s.timeZone);
    const week = taskDayKey(new Date(s.now.getTime() + 7 * 86_400_000), s.timeZone);
    const rows = { Vencidas: 0, "Para hoy": 0, "Próximos 7 días": 0, "Más adelante": 0, "Sin fecha": 0 };
    for (const { dueDate } of tasks) {
      if (!dueDate) rows["Sin fecha"]++;
      else if (taskDueChip(dueDate, s.now, s.timeZone).overdue) rows.Vencidas++;
      else {
        const day = taskDayKey(dueDate, s.timeZone);
        rows[day === today ? "Para hoy" : day <= week ? "Próximos 7 días" : "Más adelante"]++;
      }
    }
    return { unit: "cantidad", scope: "Asignadas a ti y sin completar", points: Object.entries(rows).map(([label, value]) => ({ label, value })), headline: { value: String(rows.Vencidas), label: rows.Vencidas === 1 ? "Vencida" : "Vencidas" } };
  },
  async proyectos_avance(db, { orgId }) {
    const projects = await db.project.findMany({ where: { organizationId: orgId }, orderBy: { updatedAt: "desc" }, select: { name: true, tasks: { where: { organizationId: orgId }, select: { isCompleted: true } } } });
    const rows = projects.map((p) => ({ name: p.name, done: p.tasks.filter((t) => t.isCompleted).length, total: p.tasks.length }));
    const withTasks = rows.filter((r) => r.total > 0);
    const open = withTasks.filter((r) => r.done < r.total).sort((a, b) => a.done / a.total - b.done / b.total);
    const shown = open.slice(0, TOP);
    const notes = [
      open.length > shown.length ? `Se ven los ${shown.length} con menos avance de ${open.length} en curso.` : "",
      withTasks.length > open.length ? `${plural(withTasks.length - open.length, "proyecto terminado", "proyectos terminados")} aparte.` : "",
      rows.length > withTasks.length ? `${plural(rows.length - withTasks.length, "proyecto sin tareas", "proyectos sin tareas")} no se mide.` : "",
    ].filter(Boolean).join(" ");
    return { unit: "porcentaje", scope: "En curso, por tareas completadas", points: shown.map((r) => ({ label: r.name, value: Math.floor((r.done / r.total) * 100), detail: `${r.done} de ${r.total} tareas` })), headline: { value: String(open.length), label: open.length === 1 ? "Proyecto en curso" : "Proyectos en curso" }, note: notes || undefined };
  },
  async citas_estado(db, s) {
    const from = new Date(s.now.getTime() - 30 * 86_400_000);
    const groups = await db.appointment.groupBy({ by: ["status"], where: { organizationId: s.orgId, startTime: { gte: from, lte: s.now } }, _count: { _all: true } });
    const rows = new Map<string, number>();
    for (const g of groups) { const k = APPT_LABEL[g.status.toUpperCase()] ?? g.status; rows.set(k, (rows.get(k) ?? 0) + g._count._all); }
    const total = [...rows.values()].reduce((a, b) => a + b, 0);
    return { unit: "cantidad", scope: "Últimos 30 días", points: topWithRest([...rows].map(([label, value]) => ({ label, value }))), headline: { value: String(total), label: total === 1 ? "Cita" : "Citas" }, note: rows.has("Confirmada") ? "Las confirmadas ya pasaron y nadie las marcó como hechas." : undefined };
  },
  async contenido_estado(db, s) {
    const key = monthKeyInZone(s.now, s.timeZone);
    // `date` es un día guardado a medianoche UTC: el mes se corta en UTC, no en la zona.
    const groups = await db.contentItem.groupBy({ by: ["publishStatus"], where: { organizationId: s.orgId, date: { gte: new Date(`${key}-01T00:00:00Z`), lt: new Date(`${nextMonthKey(key)}-01T00:00:00Z`) } }, _count: { _all: true } });
    const count = new Map(groups.map((g) => [g.publishStatus, g._count._all]));
    const total = groups.reduce((n, g) => n + g._count._all, 0);
    const order = [...Object.keys(CONTENT_LABEL), ...[...count.keys()].filter((k) => !(k in CONTENT_LABEL))];
    return { unit: "cantidad", scope: "Piezas de este mes", points: order.filter((k) => count.has(k)).map((k) => ({ label: CONTENT_LABEL[k] ?? k, value: count.get(k)! })), headline: total ? { value: `${count.get("subido") ?? 0} de ${total}`, label: "Subidas" } : undefined };
  },
  async videos_vistas(db, { orgId }) {
    const videos = await db.video.findMany({ where: { organizationId: orgId, views: { gt: 0 } }, orderBy: { views: "desc" }, take: 6, select: { title: true, platform: true, views: true } });
    return { unit: "cantidad", scope: "Los 6 más vistos", points: videos.map((v) => ({ label: v.title, value: v.views, detail: v.platform })) };
  },
};

// Igual que `visibleContactWhere` (visible-contacts.ts): los contactos de una empresa que los oculta no cuentan.
const visibleContact = { OR: [{ companyId: null }, { company: { is: { hideContacts: false } } }] };

/** Una serie. null si la persona no tiene permiso: quien llama responde «sin permiso» sin consultar nada. */
export async function loadDataset(db: DatasetDb, scope: DatasetScope, viewer: Viewer, id: DatasetId): Promise<ChartData | null> {
  if (!canSeeDataset(id, viewer)) return null;
  const body = await LOADERS[id](db, scope);
  return { id, title: DATASETS[id].title, form: DATASETS[id].form, generatedAt: scope.now.toISOString(), ...body };
}

/** Todas las series que la persona puede ver, en una línea cada una. La que falle se omite: el chat sigue. */
export async function loadFigures(db: DatasetDb, scope: DatasetScope, viewer: Viewer): Promise<{ id: DatasetId; line: string }[]> {
  const all = await Promise.all(
    DATASET_IDS.map((id) =>
      loadDataset(db, scope, viewer, id).catch((error) => {
        console.error(`[asistente] no se pudo calcular ${id}:`, error instanceof Error ? error.name : "error");
        return null;
      }),
    ),
  );
  return all.flatMap((d) => (d ? [{ id: d.id, line: figureLine(d) }] : []));
}
