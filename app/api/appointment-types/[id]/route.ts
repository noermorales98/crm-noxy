import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { assertOrgRefs } from "@/src/lib/org-refs";
import { parseAppointmentType } from "@/src/lib/appointment-type-input";
import { SLUG_TAKEN, slugTaken } from "@/src/lib/appointment-type-slug";
import { plural } from "@/src/lib/vault-ui";

const NO_SESSION = { error: "Tu sesión terminó. Vuelve a entrar." };
const GONE = { error: "Ese tipo de cita ya no existe." };
type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  const type = await prisma.appointmentType.findFirst({
    where: { id, organizationId: session.currentOrganizationId },
    include: { schedule: { include: { slots: true } } },
  });
  if (!type) return NextResponse.json(GONE, { status: 404 });
  return NextResponse.json(type);
}

/** Solo cambia lo que llega: pausar un tipo no reescribe sus demás datos. */
export async function PUT(req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  const organizationId = session.currentOrganizationId;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "No llegaron los datos." }, { status: 400 });
  const parsed = parseAppointmentType(body, true);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error, field: parsed.field }, { status: 400 });
  const { companyId, scheduleId } = parsed.value as { companyId?: string | null; scheduleId?: string };
  const refError = await assertOrgRefs(prisma as never, organizationId, { companyId, scheduleId });
  if (refError) return NextResponse.json({ error: refError }, { status: 400 });

  const current = await prisma.appointmentType.findFirst({ where: { id, organizationId }, select: { slug: true } });
  if (!current) return NextResponse.json(GONE, { status: 404 });
  const { slug } = parsed.value as { slug?: string };
  if (slug && slug !== current.slug && (await slugTaken(slug, id))) return NextResponse.json({ error: SLUG_TAKEN, field: "slug" }, { status: 409 });

  try {
    const { count } = await prisma.appointmentType.updateMany({ where: { id, organizationId }, data: parsed.value });
    if (count === 0) return NextResponse.json(GONE, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return NextResponse.json({ error: SLUG_TAKEN, field: "slug" }, { status: 409 });
    console.error("PUT /api/appointment-types/[id] error:", error);
    return NextResponse.json({ error: "No se pudo guardar. Vuelve a intentarlo." }, { status: 500 });
  }
}

/** Borrar un tipo borra sus citas en cascada: con citas no se borra, se pausa. La condición va en el propio borrado. */
export async function DELETE(_req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  const organizationId = session.currentOrganizationId;
  const { count } = await prisma.appointmentType.deleteMany({ where: { id, organizationId, appointments: { none: {} } } });
  if (count > 0) return NextResponse.json({ success: true });
  const appointments = await prisma.appointment.count({ where: { appointmentTypeId: id, organizationId } });
  if (appointments === 0) return NextResponse.json(GONE, { status: 404 });
  return NextResponse.json({ error: `Tiene ${plural(appointments, "cita", "citas")} y se borrarían con él. Ponlo en pausa: deja de recibir reservas y conserva su historial.`, appointments }, { status: 409 });
}
