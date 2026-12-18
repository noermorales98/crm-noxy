import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { hasPermission } from "@/src/lib/permissions";
import { notifyTimeZone } from "@/src/lib/notify-time";
import { dayKey, type SidebarSummary } from "@/src/lib/sidebar-insights";
import { taskDayKey } from "@/src/lib/task-due";

/**
 * Resumen ligero para el sidebar: deals con seguimiento vencido, cotizaciones por vencer, tareas tuyas,
 * citas de hoy que aún no pasan, contenido de hoy sin publicar y contenido atrasado (la misma cuenta que el saludo del Inicio). Solo lo de los módulos que puedes ver; «hoy» en la zona de la organización.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const organizationId = session.currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "No organization context" }, { status: 400 });
    const userId = session.user.id;
    const crm = hasPermission(session.role, session.permissions, "crm");
    const content = hasPermission(session.role, session.permissions, "content");

    const now = new Date();
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } });
    const timeZone = notifyTimeZone(org?.timezone);
    const today = dayKey(now, timeZone);
    // Ventana amplia y se filtra por el día en la zona de la organización (así no hace falta calcular desfases).
    const from = new Date(now.getTime() - 36 * 3_600_000);
    const to = new Date(now.getTime() + 36 * 3_600_000);
    const soon = new Date(now.getTime() + 3 * 86_400_000);

    const [overdueDeals, overdueCount, expiringQuotes, expiringCount, tasks, appointments, contentItems, overdueContent] = await Promise.all([
      crm
        ? prisma.deal.findMany({
            where: { organizationId, isArchived: false, followUpAt: { lt: now }, stage: { isWon: false, isLost: false } },
            select: { id: true, title: true, followUpAt: true },
            orderBy: { followUpAt: "asc" },
            take: 3,
          })
        : [],
      crm ? prisma.deal.count({ where: { organizationId, isArchived: false, followUpAt: { lt: now }, stage: { isWon: false, isLost: false } } }) : 0,
      crm
        ? prisma.quote.findMany({
            where: { organizationId, status: "ENVIADA", validUntil: { gte: now, lte: soon } },
            select: { folio: true, clientName: true, validUntil: true },
            orderBy: { validUntil: "asc" },
            take: 3,
          })
        : [],
      crm ? prisma.quote.count({ where: { organizationId, status: "ENVIADA", validUntil: { gte: now, lte: soon } } }) : 0,
      crm && userId
        ? prisma.task.findMany({
            where: { organizationId, assignedToId: userId, isCompleted: false, dueDate: { not: null, lt: to } },
            select: { id: true, title: true, dueDate: true },
            orderBy: { dueDate: "asc" },
            take: 50,
          })
        : [],
      crm
        ? prisma.appointment.findMany({
            where: { organizationId, status: { not: "CANCELLED" }, startTime: { gte: from, lt: to } },
            select: { id: true, startTime: true, endTime: true, guestName: true, title: true },
            orderBy: { startTime: "asc" },
            take: 20,
          })
        : [],
      content
        ? prisma.contentItem.findMany({
            where: { organizationId, date: { gte: new Date(`${today}T00:00:00Z`), lt: new Date(`${today}T23:59:59Z`) }, publishStatus: { not: "subido" } },
            select: { id: true },
            take: 50,
          })
        : [],
      // Atrasado = no subido y con fecha anterior a hoy, igual que «Tienes N piezas de contenido atrasadas» del Inicio.
      content
        ? prisma.contentItem.count({ where: { organizationId, publishStatus: { not: "subido" }, date: { lt: new Date(`${today}T00:00:00Z`) } } })
        : 0,
    ]);

    // Las tareas de solo fecha son su día de calendario, no un instante (en Cancún caerían en el día anterior).
    const overdueTasks = tasks.filter((task) => task.dueDate && taskDayKey(task.dueDate, timeZone) < today);
    const todayTasks = tasks.filter((task) => task.dueDate && taskDayKey(task.dueDate, timeZone) === today);

    const summary: SidebarSummary = {
      timeZone,
      deals: crm ? { overdue: overdueCount, top: overdueDeals.map((d) => ({ id: d.id, title: d.title, followUpAt: d.followUpAt!.toISOString() })) } : null,
      quotes: crm ? { expiring: expiringCount, top: expiringQuotes.map((q) => ({ folio: q.folio, clientName: q.clientName, validUntil: q.validUntil!.toISOString() })) } : null,
      tasks: crm ? { overdue: overdueTasks.length, today: todayTasks.length, top: overdueTasks[0] ? { id: overdueTasks[0].id, title: overdueTasks[0].title } : null } : null,
      appointments: crm
        ? {
            today: appointments
              // Solo las que aún no terminan: una cita de hoy que ya pasó no cuenta en «N hoy»; la que está en curso, sí.
              .filter((a) => dayKey(a.startTime, timeZone) === today && a.endTime > now)
              .map((a) => ({ id: a.id, startTime: a.startTime.toISOString(), label: a.title?.trim() || a.guestName })),
          }
        : null,
      content: content ? { todayPending: contentItems.length, overdue: overdueContent } : null,
    };
    return NextResponse.json(summary, { headers: { "Cache-Control": "private, max-age=30" } });
  } catch (error) {
    console.error("GET /api/sidebar/summary error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
