import { NextResponse } from "next/server";
import { KbRelationType } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { KB_LIVE } from "@/src/lib/kb-live";

// Reverse lookup: given an entity (e.g. a Project), list the KB pages/folders related to it.
// Creating/removing a relation is still done from the page side via
// POST /api/kb/[id]/relations and DELETE /api/kb/[id]/relations/[relId].
export async function GET(req: Request) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const entityType = searchParams.get("entityType");
  const entityId = searchParams.get("entityId");

  if (!entityType || !entityId || !(entityType in KbRelationType)) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const relations = await prisma.kbPageRelation.findMany({
    where: {
      entityType: entityType as KbRelationType,
      entityId,
      page: { ...KB_LIVE, organizationId: orgId },
    },
    include: {
      page: { select: { id: true, title: true, emoji: true, iconColor: true, iconBg: true, isFolder: true, updatedAt: true, parent: { select: { title: true } } } },
    },
    orderBy: { createdAt: "asc" },
    take: 500,
  });

  return NextResponse.json(relations);
}
