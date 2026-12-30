// Carga de la franja «Hoy»: consultas acotadas por fuente, sin caché compartida.
// Nunca pasa por la caché con respaldo de BD: una persona no debe ver tareas de otra por una caché.
import { todayCalendarEvents } from "./calendar-agenda.ts";
import { isDbUnavailableError } from "./db-errors.ts";
import { hasPermission, type ModulePermissions, type RoleName } from "./permissions.ts";
import {
  buildToday,
  type ApptSrc,
  type ContentSrc,
  type FollowUpSrc,
  type SourceKey,
  type TaskSrc,
  type TodayModel,
} from "./today.ts";

export const TODAY_TAKE = 6;
const DEFAULT_TIME_ZONE = "America/Cancun";

export type TodayCtx = {
  organizationId: string;
  userId: string;
  role: RoleName | null | undefined;
  permissions: Partial<ModulePermissions> | null | undefined;
  now: Date;
};

export type DayBounds = {
  /** Inicio del día de la organización (instante). */
  startOfDay: Date;
  /** Inicio del día siguiente: «hoy» es todo lo anterior a este instante. */
  startOfNextDay: Date;
  /** Medianoche UTC del día de hoy: ContentItem.date se guarda como día UTC. */
  utcToday: Date;
};

export type QueryArgs = { organizationId: string; userId: string; bounds: DayBounds; now: Date; take: number };
export type Page<T> = { rows: T[]; total: number };

export type TodayQueries = {
  timeZone(organizationId: string): Promise<string>;
  tasks(args: QueryArgs): Promise<Page<TaskSrc>>;
  followUps(args: QueryArgs): Promise<Page<FollowUpSrc>>;
  content(args: QueryArgs): Promise<Page<ContentSrc>>;
  appointments(args: QueryArgs): Promise<Page<ApptSrc>>;
  nextAppointment(args: QueryArgs): Promise<ApptSrc | null>;
  /** Eventos de Google Calendar de hoy, ya filtrados. Opcional: sin ella «Hoy» solo muestra las citas del CRM. */
  googleEvents?(args: QueryArgs): Promise<ApptSrc[]>;
};

type Scope = { organizationId: string; userId: string };

function dayKeyIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function offsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Instante en que empieza el día «YYYY-MM-DD» en la zona dada. */
export function startOfDayKey(key: string, timeZone: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const first = guess - offsetMs(new Date(guess), timeZone);
  return new Date(guess - offsetMs(new Date(first), timeZone));
}

export function dayBounds(now: Date, timeZone: string): DayBounds {
  const key = dayKeyIn(now, timeZone);
  const [y, m, d] = key.split("-").map(Number);
  const nextKey = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return {
    startOfDay: startOfDayKey(key, timeZone),
    startOfNextDay: startOfDayKey(nextKey, timeZone),
    utcToday: new Date(Date.UTC(y, m - 1, d)),
  };
}

export const taskWhere = (s: Scope, b: DayBounds) => ({
  organizationId: s.organizationId,
  assignedToId: s.userId,
  isCompleted: false,
  // Las tareas con solo fecha se guardan a medianoche UTC: la de mañana cae antes de startOfNextDay
  // en zonas al oeste de UTC, así que se excluye ese instante exacto.
  dueDate: { lt: b.startOfNextDay, not: new Date(b.utcToday.getTime() + 86_400_000) },
});

export const followUpWhere = (s: Scope, b: DayBounds) => ({
  organizationId: s.organizationId,
  isArchived: false,
  stage: { isWon: false, isLost: false },
  followUpAt: { lt: b.startOfNextDay },
});

export const contentWhere = (s: Scope, b: DayBounds) => ({
  organizationId: s.organizationId,
  publishStatus: { not: "subido" },
  date: { lt: b.utcToday },
});

export const appointmentWhere = (s: Scope, b: DayBounds, now: Date) => ({
  organizationId: s.organizationId,
  status: { not: "CANCELLED" },
  startTime: { gte: b.startOfDay, lt: b.startOfNextDay },
  endTime: { gte: now },
});

export const nextAppointmentWhere = (s: Scope, b: DayBounds) => ({
  organizationId: s.organizationId,
  status: { not: "CANCELLED" },
  startTime: { gte: b.startOfNextDay },
});

export const prismaTodayQueries: TodayQueries = {
  async timeZone(organizationId) {
    const { prisma } = await import("@/src/lib/db");
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } });
    return org?.timezone || DEFAULT_TIME_ZONE;
  },
  async tasks(a) {
    const { prisma } = await import("@/src/lib/db");
    const where = taskWhere(a, a.bounds);
    const [rows, total] = await Promise.all([
      prisma.task.findMany({ where, select: { id: true, title: true, dueDate: true }, orderBy: [{ dueDate: "asc" }, { id: "asc" }], take: a.take }),
      prisma.task.count({ where }),
    ]);
    return { rows: rows.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate as Date })), total };
  },
  async followUps(a) {
    const { prisma } = await import("@/src/lib/db");
    const where = followUpWhere(a, a.bounds);
    const [rows, total] = await Promise.all([
      prisma.deal.findMany({ where, select: { id: true, title: true, followUpAt: true }, orderBy: [{ followUpAt: "asc" }, { id: "asc" }], take: a.take }),
      prisma.deal.count({ where }),
    ]);
    return { rows: rows.map((d) => ({ id: d.id, title: d.title, followUpAt: d.followUpAt as Date })), total };
  },
  async content(a) {
    const { prisma } = await import("@/src/lib/db");
    const where = contentWhere(a, a.bounds);
    const [rows, total] = await Promise.all([
      prisma.contentItem.findMany({
        where,
        select: { id: true, clientId: true, title: true, date: true, client: { select: { name: true } } },
        orderBy: [{ date: "asc" }, { id: "asc" }],
        take: a.take,
      }),
      prisma.contentItem.count({ where }),
    ]);
    return {
      rows: rows.map((c) => ({ id: c.id, clientId: c.clientId, clientName: c.client.name, title: `${c.client.name} — ${c.title}`, date: c.date })),
      total,
    };
  },
  async appointments(a) {
    const { prisma } = await import("@/src/lib/db");
    const where = appointmentWhere(a, a.bounds, a.now);
    const [rows, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        select: { id: true, title: true, guestName: true, startTime: true, endTime: true },
        orderBy: [{ startTime: "asc" }, { id: "asc" }],
        take: a.take,
      }),
      prisma.appointment.count({ where }),
    ]);
    return { rows: rows.map(toApptSrc), total };
  },
  async googleEvents(a) {
    const { prisma } = await import("@/src/lib/db");
    const { listGoogleCalendarEvents } = await import("@/src/lib/google-calendar");
    const { GOOGLE_EVENTS_TIMEOUT_MS, googleEventsCache } = await import("@/src/lib/google-events-cache");
    const events = await googleEventsCache.get(
      `hoy:${a.organizationId}:${a.bounds.startOfDay.getTime()}`,
      () => listGoogleCalendarEvents(a.organizationId, a.bounds.startOfDay, a.bounds.startOfNextDay, { strict: true }),
      GOOGLE_EVENTS_TIMEOUT_MS,
    );
    if (!events || events.length === 0) return [];
    const ids = events.map((e) => e.id);
    // Lo que ya es otra cosa en Inicio (pieza de contenido, cita del CRM sincronizada) no se repite.
    const [content, appts] = await Promise.all([
      prisma.contentItem.findMany({ where: { organizationId: a.organizationId, googleEventId: { in: ids } }, select: { googleEventId: true } }).catch(() => []),
      prisma.appointment.findMany({ where: { organizationId: a.organizationId, googleEventId: { in: ids } }, select: { googleEventId: true } }).catch(() => []),
    ]);
    return todayCalendarEvents(events, [...content.map((c) => c.googleEventId), ...appts.map((p) => p.googleEventId)], a.bounds, a.now);
  },
  async nextAppointment(a) {
    const { prisma } = await import("@/src/lib/db");
    const row = await prisma.appointment.findFirst({
      where: nextAppointmentWhere(a, a.bounds),
      select: { id: true, title: true, guestName: true, startTime: true, endTime: true },
      orderBy: [{ startTime: "asc" }, { id: "asc" }],
    });
    return row ? toApptSrc(row) : null;
  },
};

function toApptSrc(r: { id: string; title: string | null; guestName: string; startTime: Date; endTime: Date }): ApptSrc {
  return { id: r.id, title: r.title || r.guestName, startTime: r.startTime, endTime: r.endTime };
}

/** Citas del CRM más los eventos de hoy de Google Calendar. Google es de mejor esfuerzo: si falla, «Hoy» sigue con el CRM. */
async function appointmentsWithGoogle(queries: TodayQueries, args: QueryArgs): Promise<Page<ApptSrc>> {
  // Se lanzan a la vez: el tiempo límite de Google no se suma a la consulta del CRM.
  const google = (async (): Promise<ApptSrc[]> => {
    try {
      return (await queries.googleEvents?.(args)) ?? [];
    } catch {
      return [];
    }
  })();
  const page = await queries.appointments(args);
  const extra = await google;
  if (extra.length === 0) return page;
  const rows = [...page.rows, ...extra].sort((a, b) => a.startTime.getTime() - b.startTime.getTime() || (a.id < b.id ? -1 : 1));
  return { rows, total: page.total + extra.length };
}

export async function loadToday(ctx: TodayCtx, queries: TodayQueries = prismaTodayQueries): Promise<TodayModel> {
  let timeZone = DEFAULT_TIME_ZONE;
  try {
    timeZone = (await queries.timeZone(ctx.organizationId)) || DEFAULT_TIME_ZONE;
  } catch (error) {
    if (isDbUnavailableError(error)) throw error;
  }
  const args: QueryArgs = {
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    bounds: dayBounds(ctx.now, timeZone),
    now: ctx.now,
    take: TODAY_TAKE,
  };

  const launched: { key: SourceKey; run: () => Promise<Page<unknown>> }[] = [
    { key: "task", run: () => queries.tasks(args) },
    { key: "followUp", run: () => queries.followUps(args) },
  ];
  if (hasPermission(ctx.role, ctx.permissions, "content")) launched.push({ key: "content", run: () => queries.content(args) });
  launched.push({ key: "appointment", run: () => appointmentsWithGoogle(queries, args) });

  const settled = await Promise.allSettled(launched.map((l) => l.run()));
  const rejected = settled.filter((s): s is PromiseRejectedResult => s.status === "rejected");
  if (rejected.length === settled.length && rejected.every((r) => isDbUnavailableError(r.reason))) {
    throw rejected[0].reason;
  }

  const pages: Partial<Record<SourceKey, Page<unknown>>> = {};
  const failed: SourceKey[] = [];
  launched.forEach((l, i) => {
    const s = settled[i];
    if (s.status === "fulfilled") pages[l.key] = s.value;
    else failed.push(l.key);
  });

  const rowsOf = <T>(k: SourceKey) => (pages[k] ? (pages[k]!.rows as T[]) : undefined);
  const total = (k: SourceKey) => pages[k]?.total ?? 0;

  const noRows = (Object.keys(pages) as SourceKey[]).every((k) => pages[k]!.rows.length === 0);
  let nextAppointment: ApptSrc | undefined;
  if (noRows && failed.length === 0) {
    try {
      nextAppointment = (await queries.nextAppointment(args)) ?? undefined;
    } catch {
      nextAppointment = undefined; // solo adorno del estado vacío: no cuenta como fuente caída
    }
  }

  return buildToday({
    now: ctx.now,
    timeZone,
    tasks: rowsOf<TaskSrc>("task"),
    followUps: rowsOf<FollowUpSrc>("followUp"),
    content: rowsOf<ContentSrc>("content"),
    appointments: rowsOf<ApptSrc>("appointment"),
    totals: { tasks: total("task"), followUps: total("followUp"), content: total("content"), appointments: total("appointment") },
    failed,
    nextAppointment,
  });
}
