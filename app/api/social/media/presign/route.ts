import { NextResponse } from "next/server";
import { z } from "zod";
import { mediaService, requireOrg, socialError } from "@/src/lib/social/server";

export const maxDuration = 30;

const body = z.object({
  clientId: z.string().min(1).max(191),
  fileName: z.string().max(255).optional(),
  contentType: z.string().min(1).max(64),
  // Hasta 4 GiB: cabe en una sola subida a R2 y cubre un Reel de 300 MB con holgura; el tope real lo ponen la red y el espacio.
  bytes: z.number().int().positive().max(4 * 1024 * 1024 * 1024),
  accountIds: z.array(z.string().min(1).max(191)).min(1).max(10),
  postKind: z.enum(["POST", "REEL", "STORY", "VIDEO"]).optional(),
  // Medidas del video que lee el navegador; el peso y el tipo reales los verifica el servidor al confirmar.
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
    const r = await mediaService().presign({ orgId: ctx.orgId, ...parsed.data });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudo preparar la subida");
  }
}
