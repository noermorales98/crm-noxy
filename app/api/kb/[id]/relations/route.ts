import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { KB_LIVE } from "@/src/lib/kb-live";
import { relationTarget } from "@/src/lib/kb-relation-target";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });

  const { id } = await params;

  const page = await prisma.kbPage.findFirst({ where: { ...KB_LIVE, id, organizationId: orgId }, select: { id: true } });
  if (!page) return NextResponse.json({ error: "Ese documento ya no existe." }, { status: 404 });

  const relations = await prisma.kbPageRelation.findMany({
    where: { pageId: id, page: KB_LIVE },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json(relations);
}

export async function POST(req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });

  const { id } = await params;
  const { entityType, entityId, entityLabel, acceptPublic } = await req.json();

  if (![entityType, entityId, entityLabel].every((value) => typeof value === "string" && value)) {
    return NextResponse.json({ error: "entityType, entityId, entityLabel required" }, { status: 400 });
  }

  const page = await prisma.kbPage.findFirst({ where: { ...KB_LIVE, id, organizationId: orgId }, select: { id: true } });
  if (!page) return NextResponse.json({ error: "Ese documento ya no existe." }, { status: 404 });

  const target = await relationTarget(prisma, orgId, id, entityType, entityId);
  if (!target) return NextResponse.json({ error: "Esa ficha ya no existe." }, { status: 404 });
  // Enlazarlo a un proyecto público lo enseña fuera: hace falta un sí expreso.
  if (target.audience && acceptPublic !== true) {
    return NextResponse.json({ error: `${target.audience} podrá abrirlo.`, audience: target.audience }, { status: 409 });
  }

  const relation = await prisma.kbPageRelation.upsert({
    where: { pageId_entityType_entityId: { pageId: id, entityType, entityId } },
    update: { entityLabel },
    create: { pageId: id, entityType, entityId, entityLabel },
  });

  return NextResponse.json(relation, { status: 201 });
}
