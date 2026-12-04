import { NextResponse } from "next/server";
import { z } from "zod";
import { publisher, requireOrg, socialError } from "@/src/lib/social/server";
import { prisma } from "@/src/lib/db";
import { exposeTargetDetail } from "@/src/lib/social/meta-error-detail";

const CAL_MAX = 300;

const body = z.object({
  clientId: z.string().min(1).max(191),
  caption: z.string().max(63206),
  /** Forma de la fase 1 (una sola imagen). Con varios archivos se usa `mediaIds`, en el orden elegido. */
  mediaId: z.string().min(1).max(191).optional(),
  mediaIds: z.array(z.string().min(1).max(191)).min(1).max(10).optional(),
  kind: z.enum(["POST", "REEL", "STORY", "VIDEO"]).default("POST"),
  /** Pieza del calendario desde la que se publica (el servicio comprueba que sea de la organización y del cliente). */
  contentItemId: z.string().min(1).max(191).optional(),
  /** ISO 8601 con zona (p. ej. 2026-12-18T14:30:00.000Z). Sin él se queda como borrador listo para «Publicar ahora». */
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  accounts: z.array(z.object({ accountId: z.string().min(1).max(191), caption: z.string().max(63206).optional() })).min(1).max(10),
}).refine((v) => (v.mediaId !== undefined) !== (v.mediaIds !== undefined), { message: "Usa mediaId o mediaIds, no ambos" });

export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const { scheduledAt, ...rest } = parsed.data;
    const r = await publisher().create({ orgId: ctx.orgId, userId: ctx.userId, ...rest, scheduledAt: scheduledAt ? new Date(scheduledAt) : null });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudo preparar la publicación");
  }
}

export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const q = new URL(req.url).searchParams;
  const clientId = q.get("clientId");
  if (!clientId || clientId.length > 191) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  // Ventana del calendario (opcional): publicadas y programadas dentro de [from, to).
  const from = q.get("from") ? new Date(q.get("from") as string) : null;
  const to = q.get("to") ? new Date(q.get("to") as string) : null;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime())) || (!!from !== !!to) || (from && to && (to <= from || to.getTime() - from.getTime() > 62 * 24 * 3600 * 1000))) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const range = from && to ? { gte: from, lt: to } : null;
  try {
    const posts = await prisma.socialPost.findMany({
      where: {
        organizationId: ctx.orgId,
        contentClientId: clientId,
        ...(range ? { OR: [{ publishedAt: range }, { scheduledAt: range }, { publishedAt: null, scheduledAt: null, createdAt: range }] } : {}),
      },
      select: { id: true, captionBase: true, kind: true, contentItemId: true, status: true, scheduledAt: true, createdAt: true, publishedAt: true, targets: { select: { id: true, status: true, permalink: true, error: true, errorDetail: true, outcomeUnknown: true, failKind: true, nextCheckAt: true, account: { select: { id: true, network: true, name: true } } }, take: 20 } },
      orderBy: { createdAt: "desc" },
      take: (range ? CAL_MAX : 30) + 1,
    });
    const limit = range ? CAL_MAX : 30;
    // El detalle del error sale ya validado y saneado (nunca el texto guardado tal cual).
    const view = posts.slice(0, limit).map((p) => ({ ...p, targets: p.targets.map(exposeTargetDetail) }));
    return NextResponse.json({ posts: view, truncated: posts.length > limit });
  } catch (e) {
    return socialError(e, "No se pudieron leer las publicaciones");
  }
}
