import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { mediaService, requireOrg } from "@/src/lib/social/server";

export const maxDuration = 30;

const body = z.object({
  mediaId: z.string().min(1).max(191),
  accountIds: z.array(z.string().min(1).max(191)).max(10).optional(),
});

export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await mediaService().confirm({ orgId: ctx.orgId, ...parsed.data });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudo confirmar la imagen");
  }
}
