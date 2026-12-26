import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { parseSchedule } from "@/src/lib/schedule-input";

const NO_SESSION = { error: "Tu sesión terminó. Vuelve a entrar." };

export async function GET() {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const schedules = await prisma.availabilitySchedule.findMany({
    where: { organizationId: session.currentOrganizationId },
    include: {
      slots: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
      // De qué tipos es este horario: cambiarlo cambia lo que se puede reservar en ellos.
      appointmentTypes: { select: { id: true, name: true, isActive: true }, orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(schedules);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const parsed = parseSchedule(await req.json().catch(() => null), false);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error, days: parsed.days }, { status: 400 });
  try {
    const { slots, ...data } = parsed.value;
    const schedule = await prisma.availabilitySchedule.create({
      data: { name: data.name!, timezone: data.timezone!, organizationId: session.currentOrganizationId, slots: { create: slots ?? [] } },
      include: { slots: true },
    });
    return NextResponse.json(schedule, { status: 201 });
  } catch (error) {
    console.error("POST /api/availability error:", error);
    return NextResponse.json({ error: "No se pudo crear el horario. Vuelve a intentarlo." }, { status: 500 });
  }
}
