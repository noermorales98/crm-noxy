import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import {
  completeFollowUp,
  undoFollowUp,
  followUpBodySchema,
  UndoConflictError,
  type FollowUpDeps,
} from "@/src/lib/follow-up-complete";

// El permiso "crm" de /api/deals lo exige el middleware (resolveRouteAccess).

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const organizationId = (session as { currentOrganizationId?: string }).currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { id: dealId } = await params;

    const parsed = followUpBodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
    const body = parsed.data;
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const deps: FollowUpDeps = {
        findDeal: (orgId, id) =>
          tx.deal.findFirst({ where: { id, organizationId: orgId }, select: { id: true, followUpAt: true } }),
        clearFollowUpIfSet: async (id, orgId) => {
          const r = await tx.deal.updateMany({
            where: { id, organizationId: orgId, followUpAt: { not: null } },
            data: { followUpAt: null },
          });
          return r.count === 1;
        },
        restoreFollowUpIfNull: async (id, orgId, value) => {
          const r = await tx.deal.updateMany({
            where: { id, organizationId: orgId, followUpAt: null },
            data: { followUpAt: value },
          });
          return r.count === 1;
        },
        createActivity: (data) => tx.activityLog.create({ data, select: { id: true } }),
        deleteDoneActivityIfRecent: async ({ id, dealId: dId, organizationId: orgId, description, createdAfter }) => {
          const r = await tx.activityLog.deleteMany({
            where: { id, dealId: dId, organizationId: orgId, type: "NOTA", description, createdAt: { gte: createdAfter } },
          });
          return r.count === 1;
        },
      };
      if (body.action === "complete") {
        const r = await completeFollowUp(deps, { organizationId, dealId, userId: session.user?.id ?? null, now });
        return r.ok
          ? ({ ok: true, payload: { previousFollowUpAt: r.previousFollowUpAt, activityId: r.activityId } } as const)
          : r;
      }
      const r = await undoFollowUp(deps, {
        organizationId,
        dealId,
        previousFollowUpAt: body.previousFollowUpAt,
        activityId: body.activityId,
        now,
      });
      return r.ok ? ({ ok: true, payload: {} } as const) : r;
    });

    if (!result.ok) {
      const error =
        result.status === 404
          ? "No encontrado"
          : body.action === "undo"
            ? "El deal ya tiene un seguimiento nuevo"
            : "El deal no tiene seguimiento";
      return NextResponse.json({ error }, { status: result.status });
    }
    return NextResponse.json(result.payload);
  } catch (error) {
    if (error instanceof UndoConflictError) {
      return NextResponse.json({ error: "El deal ya tiene un seguimiento nuevo" }, { status: 409 });
    }
    return jsonFromUnknownError(error);
  }
}
