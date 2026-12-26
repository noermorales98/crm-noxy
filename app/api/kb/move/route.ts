import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { prisma } from "@/src/lib/db";
import { KB_LIVE } from "@/src/lib/kb-live";
import { isInside, lockOrgDocs, writeKbOrder } from "@/src/lib/kb-trash";

type Tx = Prisma.TransactionClient;
type Outcome = { error: string; status: number } | null;

async function siblingIds(tx: Tx, orgId: string, parentId: string | null, exceptId: string): Promise<string[]> {
  const rows = await tx.kbPage.findMany({
    where: { ...KB_LIVE, organizationId: orgId, parentId, id: { not: exceptId } },
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

async function movePage(tx: Tx, orgId: string, id: string, parentId: string | null, index: number): Promise<Outcome> {
  await lockOrgDocs(tx, orgId);
  const find = (pageId: string) => tx.kbPage.findFirst({ where: { ...KB_LIVE, id: pageId, organizationId: orgId }, select: { id: true, parentId: true, isFolder: true } });

  const page = await find(id);
  if (!page) return { error: "Este documento ya no existe.", status: 404 };
  if (parentId) {
    const target = await find(parentId);
    if (!target) return { error: "Esa carpeta ya no existe.", status: 404 };
    if (await isInside(tx, orgId, parentId, id)) return { error: "No puedes mover una carpeta dentro de sí misma", status: 400 };
    if (page.isFolder && !target.isFolder) return { error: "Las carpetas solo pueden moverse a otras carpetas o a la raíz", status: 400 };
  }

  const order = await siblingIds(tx, orgId, parentId, id);
  order.splice(Math.min(index, order.length), 0, id);
  await tx.kbPage.updateMany({ where: { ...KB_LIVE, id, organizationId: orgId }, data: { parentId } });
  await writeKbOrder(tx, orgId, order);
  if (page.parentId !== parentId) await writeKbOrder(tx, orgId, await siblingIds(tx, orgId, page.parentId, id));
  return null;
}

const bodySchema = z.object({ id: z.string().min(1).max(191), parentId: z.string().max(191).nullish(), index: z.number().finite() });

export async function POST(req: Request) {
  const session = await auth();
  const orgId = (session as { currentOrganizationId?: string })?.currentOrganizationId;
  if (!session?.user || !orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    const { id, parentId, index } = parsed.data;
    const failed = await prisma.$transaction((tx) => movePage(tx, orgId, id, parentId || null, Math.max(0, Math.floor(index))), { timeout: 20_000, maxWait: 10_000 });
    return failed ? NextResponse.json({ error: failed.error }, { status: failed.status }) : NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromUnknownError(error, "Error al mover");
  }
}
