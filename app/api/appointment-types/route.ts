import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { assertOrgRefs } from "@/src/lib/org-refs";
import { parseAppointmentType } from "@/src/lib/appointment-type-input";
import { SLUG_TAKEN, slugTaken } from "@/src/lib/appointment-type-slug";

const NO_SESSION = { error: "Tu sesión terminó. Vuelve a entrar." };

export async function GET() {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const types = await prisma.appointmentType.findMany({
    where: { organizationId: session.currentOrganizationId },
    include: {
      schedule: true,
      company: { select: { id: true, name: true } },
      _count: { select: { appointments: true, forms: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(types);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "No llegaron los datos." }, { status: 400 });
  const parsed = parseAppointmentType(body, false);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error, field: parsed.field }, { status: 400 });
  const { companyId, scheduleId } = parsed.value as { companyId?: string | null; scheduleId: string };
  const refError = await assertOrgRefs(prisma as never, session.currentOrganizationId, { companyId, scheduleId });
  if (refError) return NextResponse.json({ error: refError }, { status: 400 });
  if (await slugTaken(String(parsed.value.slug))) return NextResponse.json({ error: SLUG_TAKEN, field: "slug" }, { status: 409 });

  try {
    const type = await prisma.appointmentType.create({
      data: { color: "#3545D6", ...(parsed.value as { name: string; slug: string; duration: number; scheduleId: string }), organizationId: session.currentOrganizationId },
      include: { schedule: true, company: { select: { id: true, name: true } } },
    });
    return NextResponse.json(type, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return NextResponse.json({ error: SLUG_TAKEN, field: "slug" }, { status: 409 });
    console.error("POST /api/appointment-types error:", error);
    return NextResponse.json({ error: "No se pudo crear. Vuelve a intentarlo." }, { status: 500 });
  }
}
