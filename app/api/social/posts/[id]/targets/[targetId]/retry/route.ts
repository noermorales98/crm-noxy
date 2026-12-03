import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { publisher, requireOrg } from "@/src/lib/social/server";

export const maxDuration = 60;

const body = z.object({ confirm: z.boolean().optional() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string; targetId: string }> }) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const { id, targetId } = await params;
  try {
    const r = await publisher().retryTarget(ctx.orgId, id, targetId, { confirm: parsed.data.confirm });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudo reintentar");
  }
}
