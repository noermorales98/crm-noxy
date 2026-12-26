import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { saveExtra } from "@/src/lib/special-dates";

const NO_SESSION = { error: "Tu sesión terminó. Vuelve a entrar." };
type Context = { params: Promise<{ id: string }> };

export async function PUT(req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  try {
    return await saveExtra(session.currentOrganizationId, (await req.json().catch(() => null)) ?? {}, id);
  } catch (error) {
    console.error("PUT /api/availability/extended/[id] error:", error);
    return NextResponse.json({ error: "No se pudo guardar. Vuelve a intentarlo." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: Context) {
  const session = await auth();
  if (!session?.user || !session.currentOrganizationId) return NextResponse.json(NO_SESSION, { status: 401 });
  const { id } = await context.params;
  try {
    const { count } = await prisma.extendedAvailability.deleteMany({ where: { id, organizationId: session.currentOrganizationId } });
    return count ? NextResponse.json({ success: true }) : NextResponse.json({ error: "Ese día extra ya no existe." }, { status: 404 });
  } catch (error) {
    console.error("DELETE /api/availability/extended/[id] error:", error);
    return NextResponse.json({ error: "No se pudo quitar. Vuelve a intentarlo." }, { status: 500 });
  }
}
