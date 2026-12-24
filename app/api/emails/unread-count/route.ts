import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "Falta la organización." }, { status: 400 });
    }

    const groups = await prisma.email.groupBy({
      by: ["companyId"],
      _count: { _all: true },
      where: {
        organizationId: currentOrganizationId,
        type: "RECEIVED",
        isRead: false,
        isArchived: false,
        isSpam: false,
      },
    });

    const byCompany = Object.fromEntries(groups.map((group) => [group.companyId, group._count._all]));
    const count = groups.reduce((sum, group) => sum + group._count._all, 0);
    return NextResponse.json({ count, byCompany }, { status: 200 });
  } catch (error: any) {
    console.error("GET /api/emails/unread-count error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}
