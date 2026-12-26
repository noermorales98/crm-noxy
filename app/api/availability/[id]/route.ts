import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { parseSchedule } from "@/src/lib/schedule-input";

const NO_SESSION = { error: "Tu sesión terminó. Vuelve a entrar." };
const GONE = { error: "Ese horario ya no existe." };
type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  const schedule = await prisma.availabilitySchedule.findFirst({
    where: { id, organizationId: session.currentOrganizationId },
    include: { slots: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] } },
  });
  if (!schedule) return NextResponse.json(GONE, { status: 404 });
  return NextResponse.json(schedule);
}

export async function PUT(req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  const organizationId = session.currentOrganizationId;
  const parsed = parseSchedule(await req.json().catch(() => null), true);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error, days: parsed.days }, { status: 400 });
  const { slots, ...data } = parsed.value;
  try {
    const found = await prisma.$transaction(async (tx) => {
      // Primero la marca: un horario ajeno no se toca aunque se conozca su id.
      const { count } = await tx.availabilitySchedule.updateMany({ where: { id, organizationId }, data: { ...data, updatedAt: new Date() } });
      if (count === 0) return false;
      if (slots) {
        await tx.availabilitySlot.deleteMany({ where: { scheduleId: id } });
        await tx.availabilitySlot.createMany({ data: slots.map((slot) => ({ ...slot, scheduleId: id })) });
      }
      return true;
    });
    return found ? NextResponse.json({ success: true }) : NextResponse.json(GONE, { status: 404 });
  } catch (error) {
    console.error("PUT /api/availability/[id] error:", error);
    return NextResponse.json({ error: "No se pudo guardar el horario. Vuelve a intentarlo." }, { status: 500 });
  }
}

/** Borrar un horario borra sus tipos y, con ellos, sus citas: en uso no se borra. */
export async function DELETE(_req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  const organizationId = session.currentOrganizationId;
  const { count } = await prisma.availabilitySchedule.deleteMany({ where: { id, organizationId, appointmentTypes: { none: {} } } });
  if (count > 0) return NextResponse.json({ success: true });
  const types = await prisma.appointmentType.findMany({ where: { scheduleId: id, organizationId }, select: { name: true } });
  if (types.length === 0) return NextResponse.json(GONE, { status: 404 });
  return NextResponse.json({ error: `Lo usan estos tipos de cita: ${types.map((type) => type.name).join(", ")}. Cámbiales el horario y vuelve a intentarlo.` }, { status: 409 });
}
