import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { assertOrgRefs } from "@/src/lib/org-refs";
import { losesMoreThanSeen } from "@/src/lib/vault-ui";
import { auth } from "@/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const organizationId = (session as any).currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });

    const existing = await prisma.client.findFirst({ where: { id, organizationId } });
    if (!existing) return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });

    const body = await req.json();
    const refError = await assertOrgRefs(prisma as never, organizationId, { companyId: body.companyId, contactId: body.contactId });
    if (refError) return NextResponse.json({ error: refError }, { status: 400 });
    const fields = [
      "name", "monthlyFee", "currency", "startDate", "billingDay", "notes",
      "isActive", "companyId", "contactId", "autoMarkPaid",
      "contactName", "phone", "phoneCode", "email",
    ] as const;

    const updateData: Record<string, any> = {};
    for (const f of fields) {
      if (body[f] === undefined) continue;
      if (f === "monthlyFee") updateData[f] = parseFloat(body[f]);
      else if (f === "billingDay") updateData[f] = parseInt(body[f]);
      else if (f === "startDate") updateData[f] = new Date(body[f]);
      else updateData[f] = body[f] ?? null;
    }

    const client = await prisma.client.update({
      where: { id },
      data: updateData,
      include: {
        company: { select: { id: true, name: true } },
        contact: { select: { id: true, firstName: true, lastName: true } },
        payments: { orderBy: [{ year: "desc" }, { month: "desc" }], take: 13 },
      },
    });

    return NextResponse.json(client);
  } catch (error) {
    console.error("PATCH /api/clients/[id] error:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const organizationId = (session as any).currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });

    const search = new URL(req.url).searchParams;
    const vault = search.get("vault");
    if (vault !== "delete" && vault !== "keep") {
      return NextResponse.json({ error: "Indica si se borra o se conserva la bóveda" }, { status: 400 });
    }

    const existing = await prisma.client.findFirst({
      where: { id, organizationId },
      select: { _count: { select: { vaultEntries: true, payments: true } } },
    });
    if (!existing) return NextResponse.json({ error: "Este cliente ya no existe. Recarga la página." }, { status: 404 });

    if (vault === "keep") {
      await prisma.client.update({
        where: { id },
        data: { listedInClients: false, isActive: false },
      });
      return NextResponse.json({ success: true, keptVault: true });
    }

    // Borrar arrastra accesos y cobros: si hay más de los que la persona vio en la ventana, se le vuelve a preguntar.
    const now = { entries: existing._count.vaultEntries, payments: existing._count.payments };
    if (losesMoreThanSeen({ entries: search.get("entries"), payments: search.get("payments") }, now)) {
      return NextResponse.json({ error: "Este cliente tiene más datos guardados de los que se veían. Revisa lo que se pierde y confirma otra vez.", ...now }, { status: 409 });
    }

    await prisma.client.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/clients/[id] error:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
