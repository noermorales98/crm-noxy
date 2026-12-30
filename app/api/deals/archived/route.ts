import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import { historyRange, historyWhere } from "@/src/lib/sales-history";

// Historial de ventas: lo archivado y las ventas ganadas que aún no se archivan («En proceso» en la pantalla).

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const organizationId = (session as { currentOrganizationId?: string }).currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "No organization context" }, { status: 400 });

    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month");
    const year = searchParams.get("year");
    const pipelineId = searchParams.get("pipelineId");
    const type = searchParams.get("type"); // won, lost, all

    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } });
    const range = historyRange(Number(year) || null, Number(month) || null, org?.timezone || "America/Cancun");
    const where = {
      organizationId,
      ...(pipelineId ? { pipelineId } : {}),
      ...historyWhere(type === "won" || type === "lost" ? type : "all", range),
    };

    const deals = await prisma.deal.findMany({
      where,
      orderBy: [{ archivedAt: { sort: "desc", nulls: "first" } }, { wonAt: "desc" }],
      include: {
        stage: true,
        contact: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        company: { select: { id: true, name: true } },
        pipeline: { select: { id: true, name: true } },
        quotes: { orderBy: { issuedAt: "asc" }, select: { id: true, folio: true, status: true, total: true, currency: true } },
      },
    });

    return NextResponse.json(deals);
  } catch (error) {
    console.error("GET /api/deals/archived error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
