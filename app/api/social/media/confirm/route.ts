import { NextResponse } from "next/server";
import { z } from "zod";
import { mediaService, requireOrg, socialError } from "@/src/lib/social/server";

export const maxDuration = 30;

const body = z.object({
  mediaId: z.string().min(1).max(191),
  accountIds: z.array(z.string().min(1).max(191)).min(1).max(10),
  postKind: z.enum(["POST", "REEL", "STORY", "VIDEO"]).optional(),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  durationSec: z.number().positive().max(86400).optional(),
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
    return socialError(e, "No se pudo confirmar el archivo");
  }
}
