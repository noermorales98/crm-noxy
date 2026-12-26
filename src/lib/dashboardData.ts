import { cache } from "react";
import { ACTIVE_DEALS } from "@/src/lib/deal-filters";
import { prisma } from "@/src/lib/db";
import { visibleContactWhere } from "@/src/lib/visible-contacts";
import { listGoogleCalendarEvents } from "@/src/lib/google-calendar";
import { withoutKnownEvents } from "@/src/lib/calendar-agenda";
import { loadMonthMetrics, type InProgressSales } from "@/src/lib/month-metrics";
import { monthKeyInZone } from "@/src/lib/month-close";
import { loadIfContentAllowed, loadWeekContent, shiftDateKey, utcDayFromKey, zonedDateKey } from "@/src/lib/week-content";
import { notifyTimeZone } from "@/src/lib/notify-time";
import { mergeStageGroups, moneyByCurrency, pendingMoney, sumMoney } from "@/src/lib/money-sum";
import { GOOGLE_EVENTS_TIMEOUT_MS, googleEventsCache } from "@/src/lib/google-events-cache";
import type { Money } from "@/src/lib/deal-sales";
import type { Appointment, AppointmentType, Contact, Task, EmailCampaign, Project, ActivityLog } from "@prisma/client";

export interface DealsByStageEntry {
  stageId: string;
  name: string;
  color: string;
  count: number;
  /** Valor de los deals de la etapa, por moneda. */
  value: Money;
}

export interface FollowUpDeal {
  id: string;
  title: string;
  followUpAt: string;
  contact: { firstName: string; lastName: string | null } | null;
}

export interface RecentPaymentEntry {
  id: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: Date;
  receivedAt: Date | null;
  source: "deal" | "client";
  label: string;
}

export interface ClientPaymentStats {
  /** Mensualidades activas, una cifra por moneda (no se suman monedas distintas). */
  mrr: Money;
  pendingCount: number;
  /** Clientes recurrentes activos: el total del que sale `pendingCount`. */
  activeCount: number;
}

export interface ClientPaymentRow {
  id: string;
  name: string;
  monthlyFee: number;
  currency: string;
  billingDay: number;
  isPaid: boolean;
  receivedAt: string | null;
}

export interface WeekContentData {
  today?: string;
  clients: {
    clientId: string;
    name: string;
    items: { id: string; title: string; date: string; publishStatus: string }[];
  }[];
}

export interface ContentPieceRow {
  id: string;
  title: string;
  type: string;
  publishStatus: string;
  date: string;
  time: string | null;
  clientId: string;
  clientName: string;
  hook: string | null;
  note: string | null;
}

/** Cierre del mes en curso: lo mismo que ve /pipeline/historial (ganadas, perdidos, cobros y lo que sigue a mitad de proceso). */
export interface MonthSalesData {
  month: string;
  won: { count: number; byCurrency: Money };
  lost: { count: number };
  closingRate: number | null;
  paymentsReceived: Money;
  inProgress: InProgressSales;
}

export interface LostDealRow {
  id: string;
  title: string;
  value: number | null;
  currency: string;
  lostReason: string | null;
  lostAt: string | null;
  contactName: string | null;
}

export interface QuoteRow {
  id: string;
  folio: string;
  clientName: string;
  clientCompany: string | null;
  status: string;
  total: number;
  currency: string;
  validUntil: string | null;
  /** Saldo que falta cobrar (solo cotizaciones con pago en dos partes). */
  balance: number | null;
  dealId: string | null;
  dealTitle: string | null;
}

export interface GoogleCalendarData {
  connected: boolean;
  /** Google no respondió a tiempo: la lista vacía no significa «sin eventos». */
  unavailable?: boolean;
  events: {
    id: string;
    summary: string;
    start: string;
    end: string;
    location: string | null;
    htmlLink: string | null;
    description: string | null;
  }[];
}

export interface RecentDealEntry {
  id: string;
  title: string;
  value: number | null;
  currency: string;
  createdAt: Date;
  stage: { name: string; color: string };
  contact: { firstName: string; lastName: string | null } | null;
}

export interface RecentActivityEntry extends Pick<ActivityLog, "id" | "type" | "description" | "createdAt"> {
  createdBy: { name: string | null } | null;
  deal: { title: string } | null;
}

/** Every piece of data any dashboard widget or tab can render. All optional: only populated when a fetcher for that key actually ran. */
export interface DashboardData {
  contactsCount?: number;
  newContactsCount?: number;
  upcomingAppointmentsCount?: number;
  pendingTasksCount?: number;
  campaignsCount?: number;
  projectsCount?: number;
  pipelineValue?: number;
  dealStats?: { closingRate: number };
  revenueThisMonth?: number;
  pendingPaymentsValue?: Money;
  vaultClientsCount?: number;
  latestContacts?: Contact[];
  upcomingAppointments?: (Appointment & { appointmentType: AppointmentType | null })[];
  pendingTasks?: (Task & { assignedTo?: { name: string | null } })[];
  dealsByStage?: DealsByStageEntry[];
  latestCampaigns?: EmailCampaign[];
  recentProjects?: Project[];
  recentPayments?: RecentPaymentEntry[];
  followUpDeals?: FollowUpDeal[];
  followUpCount?: number;
  recentActivity?: RecentActivityEntry[];
  recentDeals?: RecentDealEntry[];
  clientPaymentStats?: ClientPaymentStats;
  clientPaymentsList?: ClientPaymentRow[];
  googleCalendar?: GoogleCalendarData;
  contentCalendarsCount?: number;
  contentDueTodayCount?: number;
  contentPendingMonthCount?: number;
  contentUpcoming?: ContentPieceRow[];
  contentInEditing?: ContentPieceRow[];
  weekContent?: WeekContentData;
  companiesCount?: number;
  openQuotesCount?: number;
  monthSales?: MonthSalesData;
  pipelineByCurrency?: Money;
  lostDealsRecent?: LostDealRow[];
  unlinkedPaidQuotes?: { count: number; rows: QuoteRow[] };
  partialQuotes?: QuoteRow[];
  openQuotesList?: QuoteRow[];
  /** Lo que el saludo del Inicio necesita siempre, con o sin widgets: todas las tareas abiertas y el contenido atrasado. */
}

export type DataKey = keyof DashboardData;

/** Tiempo máximo que Inicio espera a Google Calendar antes de mostrar el resto. */
/** Filas de la lista de seguimientos vencidos; la cifra se cuenta aparte en la base. */
const FOLLOW_UP_LIST_LIMIT = 10;

/** Active recurring clients (billed via /pipeline "Clientes") plus their payment record for the given month, if any. */
const getActiveClientsWithCurrentPayment = cache(async (organizationId: string, month: number, year: number) => {
  const clients = await prisma.client.findMany({
    where: { organizationId, isActive: true },
    orderBy: { billingDay: "asc" },
    select: {
      id: true,
      name: true,
      monthlyFee: true,
      currency: true,
      billingDay: true,
      payments: { where: { month, year }, select: { id: true, amount: true, currency: true, status: true, receivedAt: true } },
    },
  });
  return clients.map((c) => ({ ...c, currentPayment: c.payments[0] ?? null }));
});

/** `cache` comparte el resultado dentro de una misma carga (varios widgets lo piden). */
export const organizationTimeZone = cache(async (organizationId: string): Promise<string> => {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { timezone: true },
  });
  return org?.timezone || "America/Cancun";
});

function nextMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}

const contentPieceSelect = {
  id: true,
  title: true,
  type: true,
  publishStatus: true,
  date: true,
  time: true,
  clientId: true,
  hook: true,
  note: true,
  client: { select: { name: true } },
} as const;

function toContentPieceRow(item: {
  id: string;
  title: string;
  type: string;
  publishStatus: string;
  date: Date;
  time: string | null;
  clientId: string;
  hook: string | null;
  note: string | null;
  client: { name: string };
}): ContentPieceRow {
  return {
    id: item.id,
    title: item.title,
    type: item.type,
    publishStatus: item.publishStatus,
    date: item.date.toISOString(),
    time: item.time,
    clientId: item.clientId,
    clientName: item.client.name,
    hook: item.hook,
    note: item.note,
  };
}

const quoteRowSelect = {
  id: true,
  folio: true,
  clientName: true,
  clientCompany: true,
  status: true,
  total: true,
  currency: true,
  validUntil: true,
  splitPayment: true,
  depositPercent: true,
  depositPaidAt: true,
  finalPaidAt: true,
  dealId: true,
  deal: { select: { title: true } },
} as const;

function toQuoteRow(q: {
  id: string;
  folio: string;
  clientName: string;
  clientCompany: string | null;
  status: string;
  total: number;
  currency: string;
  validUntil: Date | null;
  splitPayment: boolean;
  depositPercent: number;
  depositPaidAt: Date | null;
  finalPaidAt: Date | null;
  dealId: string | null;
  deal: { title: string } | null;
}): QuoteRow {
  const waitingBalance = q.splitPayment && q.depositPaidAt && !q.finalPaidAt;
  return {
    id: q.id,
    folio: q.folio,
    clientName: q.clientName,
    clientCompany: q.clientCompany,
    status: q.status,
    total: q.total,
    currency: q.currency,
    validUntil: q.validUntil ? q.validUntil.toISOString() : null,
    balance: waitingBalance ? Math.round(q.total * (100 - q.depositPercent)) / 100 : null,
    dealId: q.dealId,
    dealTitle: q.deal?.title ?? null,
  };
}

/** One independent Prisma fetcher per data key, so page.tsx only queries what active widgets/tabs actually need. */
export const DATA_FETCHERS: {
  [K in DataKey]: (organizationId: string, now: Date, access: { content: boolean }) => Promise<Pick<DashboardData, K>>;
} = {
  contactsCount: async (organizationId) => ({
    contactsCount: await prisma.contact.count({ where: { organizationId } }),
  }),
  newContactsCount: async (organizationId, now) => {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      newContactsCount: await prisma.contact.count({
        where: { organizationId, createdAt: { gte: startOfMonth } },
      }),
    };
  },
  upcomingAppointmentsCount: async (organizationId, now) => ({
    upcomingAppointmentsCount: await prisma.appointment.count({
      where: { organizationId, startTime: { gte: now }, status: { not: "CANCELLED" } },
    }),
  }),
  pendingTasksCount: async (organizationId) => ({
    pendingTasksCount: await prisma.task.count({ where: { organizationId, isCompleted: false } }),
  }),
  campaignsCount: async (organizationId) => ({
    campaignsCount: await prisma.emailCampaign.count({ where: { organizationId } }),
  }),
  projectsCount: async (organizationId) => ({
    projectsCount: await prisma.project.count({ where: { organizationId } }),
  }),
  pipelineValue: async (organizationId) => {
    const total = await prisma.deal.aggregate({
      where: { organizationId, ...ACTIVE_DEALS, stage: { isWon: false, isLost: false } },
      _sum: { value: true },
    });
    return { pipelineValue: total._sum.value ?? 0 };
  },
  dealStats: async (organizationId, now) => {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const [wonDeals, totalDeals] = await Promise.all([
      prisma.deal.count({
        where: { organizationId, ...ACTIVE_DEALS, stage: { isWon: true }, updatedAt: { gte: startOfMonth } },
      }),
      prisma.deal.count({
        where: { organizationId, ...ACTIVE_DEALS, stage: { OR: [{ isWon: true }, { isLost: true }] }, updatedAt: { gte: startOfMonth } },
      }),
    ]);
    return { dealStats: { closingRate: totalDeals > 0 ? Math.round((wonDeals / totalDeals) * 100) : 0 } };
  },
  revenueThisMonth: async (organizationId, now) => {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const [dealPayments, clientPayments] = await Promise.all([
      prisma.payment.aggregate({
        where: { organizationId, status: "RECIBIDO", receivedAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      prisma.clientPayment.aggregate({
        where: { organizationId, status: "RECIBIDO", receivedAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
    ]);
    const total = (dealPayments._sum.amount ?? 0) + (clientPayments._sum.amount ?? 0);
    return { revenueThisMonth: total };
  },
  pendingPaymentsValue: async (organizationId, now) => {
    const dealPayments = await prisma.payment.groupBy({
      by: ["currency"],
      where: { organizationId, status: "PENDIENTE" },
      _sum: { amount: true },
    });
    const clients = await getActiveClientsWithCurrentPayment(organizationId, now.getMonth() + 1, now.getFullYear());
    return { pendingPaymentsValue: pendingMoney(dealPayments.map((g) => ({ currency: g.currency, amount: g._sum.amount })), clients) };
  },
  vaultClientsCount: async (organizationId) => ({
    vaultClientsCount: await prisma.client.count({ where: { organizationId, isActive: true } }),
  }),
  latestContacts: async (organizationId) => ({
    latestContacts: await prisma.contact.findMany({
      where: { organizationId, ...visibleContactWhere },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  }),
  upcomingAppointments: async (organizationId, now) => ({
    upcomingAppointments: await prisma.appointment.findMany({
      where: { organizationId, startTime: { gte: now }, status: { not: "CANCELLED" } },
      include: { appointmentType: true },
      orderBy: { startTime: "asc" },
      take: 5,
    }),
  }),
  pendingTasks: async (organizationId) => ({
    pendingTasks: await prisma.task.findMany({
      where: { organizationId, isCompleted: false },
      include: { assignedTo: { select: { name: true } } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      take: 5,
    }),
  }),
  dealsByStage: async (organizationId) => {
    const [stages, totals] = await Promise.all([
      prisma.stage.findMany({ where: { pipeline: { organizationId } }, orderBy: { order: "asc" } }),
      prisma.deal.groupBy({
        by: ["stageId", "currency"],
        where: { ...ACTIVE_DEALS, stage: { pipeline: { organizationId } } },
        _count: { _all: true },
        _sum: { value: true },
      }),
    ]);
    const byStage = mergeStageGroups(totals.map((t) => ({ stageId: t.stageId, currency: t.currency, count: t._count._all, value: t._sum.value })));
    return {
      dealsByStage: stages.map((s) => ({
        stageId: s.id,
        name: s.name,
        color: s.color,
        count: byStage.get(s.id)?.count ?? 0,
        value: byStage.get(s.id)?.value ?? {},
      })),
    };
  },
  latestCampaigns: async (organizationId) => ({
    latestCampaigns: await prisma.emailCampaign.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  }),
  recentProjects: async (organizationId) => ({
    recentProjects: await prisma.project.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  }),
  recentPayments: async (organizationId) => {
    const [dealPayments, clientPayments] = await Promise.all([
      prisma.payment.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          createdAt: true,
          receivedAt: true,
          deal: { select: { title: true } },
        },
      }),
      prisma.clientPayment.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          createdAt: true,
          receivedAt: true,
          client: { select: { name: true } },
        },
      }),
    ]);
    const merged: RecentPaymentEntry[] = [
      ...dealPayments.map((p) => ({ ...p, source: "deal" as const, label: p.deal?.title ?? "—" })),
      ...clientPayments.map((p) => ({ ...p, source: "client" as const, label: p.client.name })),
    ];
    merged.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return { recentPayments: merged.slice(0, 5) };
  },
  followUpCount: async (organizationId, now) => {
    const followUpCount = await prisma.deal.count({
      where: { organizationId, ...ACTIVE_DEALS, followUpAt: { lt: now }, stage: { isWon: false, isLost: false } },
    });
    return { followUpCount };
  },
  followUpDeals: async (organizationId, now) => {
    const deals = await prisma.deal.findMany({
      where: { organizationId, ...ACTIVE_DEALS, followUpAt: { lt: now }, stage: { isWon: false, isLost: false } },
      take: FOLLOW_UP_LIST_LIMIT,
      select: {
        id: true,
        title: true,
        followUpAt: true,
        contact: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ followUpAt: "asc" }, { id: "asc" }],
    });
    return {
      followUpDeals: deals.map((d) => ({ ...d, followUpAt: d.followUpAt!.toISOString() })),
    };
  },
  recentActivity: async (organizationId) => {
    const activity = await prisma.activityLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        type: true,
        description: true,
        createdAt: true,
        createdBy: { select: { name: true } },
        deal: { select: { title: true } },
      },
    });
    return { recentActivity: activity };
  },
  recentDeals: async (organizationId) => {
    const deals = await prisma.deal.findMany({
      where: { organizationId, ...ACTIVE_DEALS },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        value: true,
        currency: true,
        createdAt: true,
        stage: { select: { name: true, color: true } },
        contact: { select: { firstName: true, lastName: true } },
      },
    });
    return { recentDeals: deals };
  },
  clientPaymentStats: async (organizationId, now) => {
    const clients = await getActiveClientsWithCurrentPayment(organizationId, now.getMonth() + 1, now.getFullYear());
    const mrr = sumMoney(clients.map((c) => ({ currency: c.currency, amount: c.monthlyFee })));
    const pendingCount = clients.filter((c) => c.currentPayment?.status !== "RECIBIDO").length;
    return { clientPaymentStats: { mrr, pendingCount, activeCount: clients.length } };
  },
  clientPaymentsList: async (organizationId, now) => {
    const clients = await getActiveClientsWithCurrentPayment(organizationId, now.getMonth() + 1, now.getFullYear());
    return {
      clientPaymentsList: clients.slice(0, 8).map((c) => ({
        id: c.id,
        name: c.name,
        monthlyFee: c.monthlyFee,
        currency: c.currency,
        billingDay: c.billingDay,
        isPaid: c.currentPayment?.status === "RECIBIDO",
        receivedAt: c.currentPayment?.receivedAt ? c.currentPayment.receivedAt.toISOString() : null,
      })),
    };
  },
  contentCalendarsCount: async (organizationId, _now, access) => ({
    contentCalendarsCount: await loadIfContentAllowed(access, 0, () =>
      prisma.contentClient.count({
        where: { organizationId, isActive: true },
      }),
    ),
  }),
  contentDueTodayCount: async (organizationId, now, access) => ({
    contentDueTodayCount: await loadIfContentAllowed(access, 0, async () => {
      const today = zonedDateKey(now, await organizationTimeZone(organizationId));
      return prisma.contentItem.count({
        where: {
          organizationId,
          date: { gte: utcDayFromKey(today), lt: utcDayFromKey(shiftDateKey(today, 1)) },
        },
      });
    }),
  }),
  contentPendingMonthCount: async (organizationId, now, access) => ({
    contentPendingMonthCount: await loadIfContentAllowed(access, 0, async () => {
      const timeZone = await organizationTimeZone(organizationId);
      const today = zonedDateKey(now, timeZone);
      const [year, month] = today.split("-");
      const monthStart = `${year}-${month}-01`;
      const nextMonth = nextMonthKey(monthStart);
      return prisma.contentItem.count({
        where: {
          organizationId,
          publishStatus: "pendiente",
          date: { gte: utcDayFromKey(monthStart), lt: utcDayFromKey(nextMonth) },
        },
      });
    }),
  }),
  contentUpcoming: async (organizationId, now, access) => ({
    contentUpcoming: await loadIfContentAllowed(access, [] as ContentPieceRow[], async () => {
      const today = zonedDateKey(now, await organizationTimeZone(organizationId));
      const items = await prisma.contentItem.findMany({
        where: {
          organizationId,
          date: { gte: utcDayFromKey(today), lt: utcDayFromKey(shiftDateKey(today, 7)) },
        },
        orderBy: [{ date: "asc" }, { time: "asc" }],
        take: 6,
        select: contentPieceSelect,
      });
      return items.map(toContentPieceRow);
    }),
  }),
  weekContent: async (organizationId, now, access) => ({
    weekContent: await loadWeekContent({
      access,
      organizationId,
      now,
      timeZone: access.content ? notifyTimeZone(await organizationTimeZone(organizationId)) : "UTC",
      findMany: (args) =>
        prisma.contentItem.findMany({
          ...args,
          select: { id: true, title: true, date: true, publishStatus: true, clientId: true, client: { select: { name: true } } },
        }),
    }),
  }),
  contentInEditing: async (organizationId, _now, access) => ({
    contentInEditing: await loadIfContentAllowed(access, [] as ContentPieceRow[], async () => {
      const items = await prisma.contentItem.findMany({
        where: { organizationId, publishStatus: "en_edicion" },
        orderBy: [{ date: "asc" }, { time: "asc" }],
        take: 6,
        select: contentPieceSelect,
      });
      return items.map(toContentPieceRow);
    }),
  }),
  companiesCount: async (organizationId) => ({
    companiesCount: await prisma.company.count({ where: { organizationId } }),
  }),
  openQuotesCount: async (organizationId) => ({
    openQuotesCount: await prisma.quote.count({
      where: { organizationId, status: { notIn: ["PAGADA", "RECHAZADA", "VENCIDA"] } },
    }),
  }),
  monthSales: async (organizationId, now) => {
    const timeZone = await organizationTimeZone(organizationId);
    const month = monthKeyInZone(now, timeZone);
    const loaded = await loadMonthMetrics(organizationId, month);
    const empty: MonthSalesData = {
      month,
      won: { count: 0, byCurrency: {} },
      lost: { count: 0 },
      closingRate: null,
      paymentsReceived: {},
      inProgress: { count: 0, byCurrency: {}, deals: [] },
    };
    if (!loaded.ok || !loaded.metrics) return { monthSales: empty };
    const m = loaded.metrics;
    return {
      monthSales: {
        month,
        won: m.won,
        lost: m.lost,
        closingRate: m.closingRate,
        paymentsReceived: m.paymentsReceived,
        inProgress: loaded.inProgress ?? empty.inProgress,
      },
    };
  },
  pipelineByCurrency: async (organizationId) => {
    const groups = await prisma.deal.groupBy({
      by: ["currency"],
      where: { organizationId, ...ACTIVE_DEALS, stage: { isWon: false, isLost: false } },
      _sum: { value: true },
    });
    const byCurrency: Money = moneyByCurrency(groups);
    return { pipelineByCurrency: byCurrency };
  },
  lostDealsRecent: async (organizationId) => {
    const deals = await prisma.deal.findMany({
      where: { organizationId, ...ACTIVE_DEALS, stage: { isLost: true } },
      orderBy: [{ lostAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
      take: 5,
      select: {
        id: true,
        title: true,
        value: true,
        currency: true,
        lostReason: true,
        lostAt: true,
        contact: { select: { firstName: true, lastName: true } },
      },
    });
    return {
      lostDealsRecent: deals.map((d) => ({
        id: d.id,
        title: d.title,
        value: d.value,
        currency: d.currency,
        lostReason: d.lostReason,
        lostAt: d.lostAt ? d.lostAt.toISOString() : null,
        contactName: d.contact ? `${d.contact.firstName} ${d.contact.lastName ?? ""}`.trim() : null,
      })),
    };
  },
  unlinkedPaidQuotes: async (organizationId) => {
    const where = { organizationId, status: "PAGADA" as const, dealId: null };
    const [count, rows] = await Promise.all([
      prisma.quote.count({ where }),
      prisma.quote.findMany({ where, orderBy: { paidAt: "desc" }, take: 5, select: quoteRowSelect }),
    ]);
    return { unlinkedPaidQuotes: { count, rows: rows.map(toQuoteRow) } };
  },
  partialQuotes: async (organizationId) => {
    const rows = await prisma.quote.findMany({
      where: { organizationId, status: "PARCIAL" },
      orderBy: { depositPaidAt: "desc" },
      take: 5,
      select: quoteRowSelect,
    });
    return { partialQuotes: rows.map(toQuoteRow) };
  },
  openQuotesList: async (organizationId) => {
    const rows = await prisma.quote.findMany({
      where: { organizationId, status: { notIn: ["PAGADA", "RECHAZADA", "VENCIDA"] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: quoteRowSelect,
    });
    return { openQuotesList: rows.map(toQuoteRow) };
  },
  googleCalendar: async (organizationId, now) => {
    const token = await prisma.googleCalendarToken.findUnique({ where: { organizationId } });
    if (!token) return { googleCalendar: { connected: false, events: [] } };

    // Se pide a Google desde «ahora»: él decide qué sigue en curso (también los de día completo, según el huso del calendario).
    const cached = await googleEventsCache
      .get(
        `agenda:${organizationId}`,
        () => listGoogleCalendarEvents(organizationId, now, new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000), { strict: true }),
        GOOGLE_EVENTS_TIMEOUT_MS,
      )
      .catch(() => null);
    if (cached === null) return { googleCalendar: { connected: true, unavailable: true, events: [] } };
    // La caché puede traer datos de hace unos minutos: se descarta lo que ya terminó (los de día completo los decide Google).
    const events = cached.filter((e) => e.allDay || e.end.getTime() > now.getTime());
    // Las piezas de contenido también viven en Google Calendar: ya salen en «Hoy» y en Contenido.
    // Si la consulta falla, el widget sigue vivo (con las piezas incluidas) en vez de tumbar Inicio.
    const contentEvents = events.length
      ? await prisma.contentItem
          .findMany({
            where: { organizationId, googleEventId: { in: events.map((e) => e.id) } },
            select: { googleEventId: true },
          })
          .catch(() => [])
      : [];
    const agenda = withoutKnownEvents(events, contentEvents.map((c) => c.googleEventId));
    return {
      googleCalendar: {
        connected: true,
        events: agenda.slice(0, 6).map((e) => ({
          id: e.id,
          summary: e.summary,
          start: e.start.toISOString(),
          end: e.end.toISOString(),
          location: e.location ?? null,
          htmlLink: e.htmlLink ?? null,
          description: e.description ?? null,
        })),
      },
    };
  },
};

export async function fetchDashboardData(
  keys: DataKey[],
  organizationId: string,
  now: Date,
  access: { content: boolean } = { content: false }
): Promise<DashboardData> {
  const uniqueKeys = Array.from(new Set(keys));
  const results = await Promise.all(uniqueKeys.map((key) => DATA_FETCHERS[key](organizationId, now, access)));
  return Object.assign({}, ...results);
}
