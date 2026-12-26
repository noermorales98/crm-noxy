import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { withCompanyName } from "@/src/lib/contact-company";

/** Qué se borra y qué se queda si se elimina la empresa: lo enseña la ventana de confirmación. */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user || !session.currentOrganizationId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await context.params;
    const company = await prisma.company.findFirst({
      where: { id, organizationId: session.currentOrganizationId },
      select: { _count: { select: { contacts: true, emails: true, campaigns: true, forms: true, taskCategories: true } } },
    });
    if (!company) return NextResponse.json({ error: "Esa empresa ya no existe." }, { status: 404 });
    return NextResponse.json(company._count);
  } catch (error) {
    console.error("GET /api/companies/[id] error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    const currentOrganizationId = (session as any)?.currentOrganizationId;
    
    if (!session?.user || !currentOrganizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;

    const company = await prisma.company.findFirst({
      where: { id, organizationId: currentOrganizationId },
      select: { id: true, name: true },
    });

    if (!company) {
      return NextResponse.json({ error: "Esa empresa ya no existe." }, { status: 404 });
    }

    // Sus contactos se quedan y conservan el nombre de la empresa como texto (si la base ya tiene la columna).
    const { stored } = await withCompanyName((omit) => prisma.contact.findFirst({ where: { organizationId: currentOrganizationId }, omit }));

    await prisma.$transaction([
      ...(stored ? [prisma.contact.updateMany({ where: { companyId: id, organizationId: currentOrganizationId }, data: { companyName: company.name } })] : []),
      prisma.email.deleteMany({ where: { companyId: id } }),
      prisma.company.delete({ where: { id } }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/companies/[id] error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
