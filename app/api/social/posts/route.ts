import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { publisher, requireOrg } from "@/src/lib/social/server";
import { prisma } from "@/src/lib/db";

const body = z.object({
  clientId: z.string().min(1).max(191),
  caption: z.string().max(2200),
  mediaId: z.string().min(1).max(191),
  accounts: z.array(z.object({ accountId: z.string().min(1).max(191), caption: z.string().max(2200).optional() })).min(1).max(10),
});

export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await publisher().create({ orgId: ctx.orgId, userId: ctx.userId, ...parsed.data });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudo preparar la publicación");
  }
}

export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const clientId = new URL(req.url).searchParams.get("clientId");
  if (!clientId || clientId.length > 191) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const posts = await prisma.socialPost.findMany({
      where: { organizationId: ctx.orgId, contentClientId: clientId },
      select: { id: true, captionBase: true, status: true, createdAt: true, publishedAt: true, targets: { select: { id: true, status: true, permalink: true, error: true, outcomeUnknown: true, account: { select: { id: true, network: true, name: true } } }, take: 20 } },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return NextResponse.json({ posts });
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudieron leer las publicaciones");
  }
}
