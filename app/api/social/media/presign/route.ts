import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { mediaService, requireOrg } from "@/src/lib/social/server";

export const maxDuration = 30;

const body = z.object({
  clientId: z.string().min(1).max(191),
  fileName: z.string().max(255).optional(),
  contentType: z.string().min(1).max(64),
  bytes: z.number().int().positive().max(20 * 1024 * 1024),
  accountIds: z.array(z.string().min(1).max(191)).min(1).max(10),
});

export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await mediaService().presign({ orgId: ctx.orgId, ...parsed.data });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudo preparar la subida");
  }
}
