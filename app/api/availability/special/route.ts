import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { orgToday } from "@/src/lib/special-dates";

/** Fechas especiales de hoy en adelante y la zona de la marca, en la que se leen los bloqueos. */
export async function GET() {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
  const organizationId = session.currentOrganizationId;
  try {
    const { timezone, today, dayStart } = await orgToday(organizationId);
    const [blocked, extras] = await Promise.all([
      prisma.blockedTime.findMany({ where: { organizationId, end: { gte: dayStart } }, orderBy: { start: "asc" }, select: { id: true, title: true, start: true, end: true } }),
      prisma.extendedAvailability.findMany({
        where: { organizationId, date: { gte: new Date(`${today}T00:00:00.000Z`) } },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        select: { id: true, title: true, date: true, startTime: true, endTime: true },
      }),
    ]);
    return NextResponse.json({ timezone, blocked, extras: extras.map((extra) => ({ ...extra, date: extra.date.toISOString().slice(0, 10) })) });
  } catch (error) {
    console.error("GET /api/availability/special error:", error);
    return NextResponse.json({ error: "No se pudieron cargar las fechas." }, { status: 500 });
  }
}
