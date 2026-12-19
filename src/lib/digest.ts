import { prisma } from "@/src/lib/db";
import { sendWhatsAppNotification } from "@/src/lib/whatsapp";
import { listGoogleCalendarEvents } from "@/src/lib/google-calendar";
import { completeWithAi } from "@/src/lib/ai-completion";
import { normalizeModelId } from "@/src/lib/ai-models";
import { formatByCurrency } from "@/src/lib/deal-sales";
import { loadWonSales } from "@/src/lib/won-sales";
import { buildContentDigestLines } from "@/src/lib/content-digest";
import { fallbackDigestMessage, isDigestDue, type DigestFrequency, type DigestScheduleConfig } from "@/src/lib/digest-schedule";
import { formatNotifyDateTime, formatNotifyShort } from "@/src/lib/notify-time";

export { isDigestDue, nextDigestRun } from "@/src/lib/digest-schedule";
export type { DigestFrequency, DigestScheduleConfig } from "@/src/lib/digest-schedule";

export async function buildDigestContext(
  orgId: string,
  userId: string,
  options?: { includeGoogleCalendar?: boolean; includeUnreadEmails?: boolean }
): Promise<string> {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const todayDay = now.getDate();

  const [
    pipelines,
    openDeals,
    overdueFollowUps,
    clients,
    pendingPayments,
    todayTasks,
    overdueTasks,
    upcomingAppointments,
  ] = await Promise.all([
    prisma.pipeline.findMany({
      where: { organizationId: orgId },
      select: { id: true, name: true },
    }),
    prisma.deal.findMany({
      where: { organizationId: orgId, isArchived: false, stage: { isWon: false, isLost: false } },
      select: {
        id: true, title: true, value: true, currency: true, followUpAt: true,
        stage: { select: { name: true, pipeline: { select: { id: true, name: true } } } },
        contact: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.deal.count({
      where: {
        organizationId: orgId,
        isArchived: false,
        followUpAt: { lt: now },
        stage: { isWon: false, isLost: false },
      },
    }),
    prisma.client.findMany({
      where: { organizationId: orgId, isActive: true },
      select: { id: true, name: true, monthlyFee: true, currency: true, billingDay: true },
    }),
    prisma.clientPayment.findMany({
      where: {
        organizationId: orgId,
        month: currentMonth,
        year: currentYear,
        status: "PENDIENTE",
      },
      include: { client: { select: { name: true, currency: true } } },
    }),
    prisma.task.findMany({
      where: {
        organizationId: orgId,
        assignedToId: userId,
        isCompleted: false,
        dueDate: { gte: todayStart, lte: todayEnd },
      },
      take: 10,
      select: { title: true, dueDate: true },
    }),
    prisma.task.count({
      where: { organizationId: orgId, assignedToId: userId, isCompleted: false, dueDate: { lt: todayStart } },
    }),
    prisma.appointment.findMany({
      where: { organizationId: orgId, startTime: { gte: new Date(), lte: in7Days }, status: { not: "CANCELLED" } },
      orderBy: { startTime: "asc" },
      take: 5,
      select: {
        startTime: true,
        appointmentType: { select: { name: true } },
        contact: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  const mrrUSD = clients.filter((c) => c.currency === "USD").reduce((s, c) => s + c.monthlyFee, 0);
  const mrrMXN = clients.filter((c) => c.currency === "MXN").reduce((s, c) => s + c.monthlyFee, 0);
  const pipelineUSD = openDeals.filter((d) => d.currency !== "MXN").reduce((s, d) => s + (d.value ?? 0), 0);
  const pipelineMXN = openDeals.filter((d) => d.currency === "MXN").reduce((s, d) => s + (d.value ?? 0), 0);

  const upcomingBillings = clients.filter((c) => {
    const diff = c.billingDay >= todayDay ? c.billingDay - todayDay : 28 - todayDay + c.billingDay;
    return diff >= 0 && diff <= 7;
  });

  const won = await loadWonSales(orgId);
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: org?.timezone || "America/Cancun",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const todayUtc = new Date(`${todayKey}T00:00:00.000Z`);
  const contentItems = await prisma.contentItem.findMany({
    where: {
      organizationId: orgId,
      client: { isActive: true },
      date: { gte: new Date(todayUtc.getTime() - 30 * 86_400_000), lt: new Date(todayUtc.getTime() + 5 * 86_400_000) },
    },
    orderBy: { date: "asc" },
    select: { date: true, title: true, publishStatus: true, client: { select: { name: true } } },
  });
  const contentLines = buildContentDigestLines(
    contentItems.map((item) => ({ date: item.date, title: item.title, publishStatus: item.publishStatus, clientName: item.client.name })),
    todayKey,
  );
  // Horas del resumen en la zona de la organización (el servidor corre en UTC).
  const fmt = (d: Date) => formatNotifyShort(d, org?.timezone);

  const lines = [
    `FECHA: ${formatNotifyDateTime(new Date(), org?.timezone, "long")}`,
    ``,
    `PIPELINES ACTIVOS: ${pipelines.length}`,
    ...pipelines.map((p) => {
      const deals = openDeals.filter((d) => d.stage.pipeline?.id === p.id);
      const usd = deals.filter((d) => d.currency !== "MXN").reduce((s, d) => s + (d.value ?? 0), 0);
      const mxn = deals.filter((d) => d.currency === "MXN").reduce((s, d) => s + (d.value ?? 0), 0);
      return `  - ${p.name}: ${deals.length} deals | USD $${usd.toLocaleString()} | MXN $${mxn.toLocaleString()}`;
    }),
    ``,
    `DEALS ABIERTOS: ${openDeals.length} | Valor USD $${pipelineUSD.toLocaleString()} | MXN $${pipelineMXN.toLocaleString()}`,
    `SEGUIMIENTOS VENCIDOS: ${overdueFollowUps}`,
    ...openDeals.slice(0, 8).map((d) => {
      const contact = d.contact ? `${d.contact.firstName} ${d.contact.lastName ?? ""}`.trim() : "sin contacto";
      const fu = d.followUpAt ? ` | seguimiento: ${fmt(d.followUpAt)}` : "";
      return `  - "${d.title}" | ${d.stage.name} | $${d.value ?? 0} ${d.currency} | ${contact}${fu}`;
    }),
    ``,
    `VENTAS GANADAS ESTE MES: ${won.month.count} | ${formatByCurrency(won.month.byCurrency)}`,
    ...won.recent.slice(0, 3).map(
      (d) => `  - "${d.title}" | $${d.value} ${d.currency}${d.quotes.length ? ` | cotización ${d.quotes.join(", ")}` : " | sin cotización"}`,
    ),
    ``,
    `CLIENTES ACTIVOS: ${clients.length}`,
    `MRR USD: $${mrrUSD.toLocaleString()} | MRR MXN: $${mrrMXN.toLocaleString()}`,
    `PAGOS PENDIENTES ESTE MES: ${pendingPayments.length}`,
    ...pendingPayments.slice(0, 8).map((p) =>
      `  - ${p.client.name}: $${p.amount} ${p.client.currency} (${p.status})`
    ),
    `COBROS PRÓXIMOS (7 días): ${upcomingBillings.length}`,
    ...upcomingBillings.map((c) =>
      `  - ${c.name}: día ${c.billingDay} | $${c.monthlyFee} ${c.currency}`
    ),
    ``,
    ...contentLines,
    ``,
    `TAREAS VENCIDAS: ${overdueTasks}`,
    `TAREAS HOY: ${todayTasks.length}`,
    ...todayTasks.map((t) => `  - ${t.title}`),
    ``,
    `CITAS PRÓXIMAS (7 días): ${upcomingAppointments.length}`,
    ...upcomingAppointments.map((a) => {
      const who = a.contact ? `${a.contact.firstName} ${a.contact.lastName ?? ""}`.trim() : "";
      return `  - ${fmt(a.startTime)} | ${a.appointmentType?.name ?? "Cita"} | ${who}`;
    }),
  ];

  if (options?.includeGoogleCalendar !== false) {
    const calendarEvents = await listGoogleCalendarEvents(orgId, now, in7Days);
    lines.push(
      ``,
      `EVENTOS GOOGLE CALENDAR (7 días): ${calendarEvents.length}`,
      ...calendarEvents.slice(0, 10).map((e) => {
        const loc = e.location ? ` | ${e.location}` : "";
        return `  - ${fmt(e.start)} | ${e.summary}${loc}`;
      })
    );
    if (calendarEvents.length === 0) {
      lines.push(`  (Sin eventos o Google Calendar no conectado)`);
    }
  }

  if (options?.includeUnreadEmails !== false) {
    const unreadCount = await prisma.email.count({
      where: { organizationId: orgId, isRead: false, isSpam: false, isArchived: false },
    });
    lines.push(``, `CORREOS SIN LEER: ${unreadCount}`);
  }

  return lines.join("\n");
}

export async function generateDigestMessage(
  context: string,
  options: { orgId: string; modelId?: string }
): Promise<{ message: string; usedFallback: boolean }> {
  const systemPrompt = `Eres un asistente de CRM. Genera un resumen ejecutivo en español para enviar por WhatsApp.
Reglas:
- Máximo 1500 caracteres
- Usa emojis con moderación (2-4 en total)
- Secciones cortas con títulos en mayúsculas
- Incluye: la sección CONTENIDO (qué se sube hoy, pendientes y atrasadas) completa, pipelines, deals pendientes/vencidos, ventas y pagos pendientes, ingresos MRR, cobros próximos, tareas, citas del CRM, correos sin leer y eventos de Google Calendar si aparecen en los datos
- Sé conciso y accionable
- NO uses markdown ni asteriscos
- Solo el texto del mensaje, sin introducción`;

  try {
    const message = await completeWithAi({
      orgId: options.orgId,
      modelId: normalizeModelId(options.modelId),
      systemPrompt,
      userPrompt: `Datos del CRM:\n\n${context}\n\nGenera el resumen para WhatsApp.`,
      maxTokens: 600,
    });
    if (message?.trim()) return { message, usedFallback: false };
    console.error("[digest] la IA devolvió un resumen vacío; se usa el texto sin IA");
  } catch (error) {
    console.error("[digest] la IA falló; se usa el texto sin IA:", error instanceof Error ? error.message : error);
  }
  return { message: fallbackDigestMessage(context), usedFallback: true };
}

export async function runDigestForUser(
  userId: string,
  orgId: string,
  options?: { sendWhatsApp?: boolean; skipScheduleCheck?: boolean; updateLastSent?: boolean }
): Promise<{ message: string; sent: boolean; context: string; usedFallback: boolean }> {
  const [schedule, user, org] = await Promise.all([
    prisma.digestSchedule.findUnique({
      where: { userId_organizationId: { userId, organizationId: orgId } },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      include: { callMeBot: true },
    }),
    prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true, name: true } }),
  ]);

  if (!org) throw new Error("Organización no encontrada");

  const config: DigestScheduleConfig & { lastSentAt?: Date | null } = schedule
    ? {
        enabled: schedule.enabled,
        frequency: schedule.frequency as DigestFrequency,
        customDays: schedule.customDays ? JSON.parse(schedule.customDays) : [],
        weeklyDay: schedule.weeklyDay,
        monthlyDay: schedule.monthlyDay,
        hour: schedule.hour,
        minute: schedule.minute,
        lastSentAt: schedule.lastSentAt,
      }
    : {
        enabled: true,
        frequency: "daily",
        customDays: [],
        weeklyDay: 1,
        monthlyDay: 1,
        hour: 8,
        minute: 0,
      };

  if (!options?.skipScheduleCheck && !isDigestDue(config, org.timezone)) {
    throw new Error("Fuera de ventana de envío programado");
  }

  const includeGoogleCalendar = schedule?.includeGoogleCalendar ?? true;
  const includeUnreadEmails = schedule?.includeUnreadEmails ?? true;
  const aiModelId = normalizeModelId(schedule?.aiModelId);
  const context = await buildDigestContext(orgId, userId, { includeGoogleCalendar, includeUnreadEmails });
  const { message, usedFallback } = await generateDigestMessage(context, { orgId, modelId: aiModelId });

  let sent = false;
  const shouldSend = options?.sendWhatsApp !== false;
  if (shouldSend) {
    if (!user?.callMeBot?.phone || !user.callMeBot.apiKey) {
      throw new Error("Configura WhatsApp (CallMeBot) en Configuración");
    }
    const header = `📊 Resumen Noxy — ${org.name}\n\n`;
    sent = await sendWhatsAppNotification(
      user.callMeBot.phone,
      user.callMeBot.apiKey,
      header + message
    );
    if (!sent) throw new Error("No se pudo enviar el WhatsApp");
  }

  if (schedule && shouldSend && options?.updateLastSent !== false) {
    await prisma.digestSchedule.update({
      where: { id: schedule.id },
      data: { lastSentAt: new Date() },
    });
  }

  return { message, sent, context, usedFallback };
}

export function parseCustomDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((d) => typeof d === "number" && d >= 0 && d <= 6);
}
