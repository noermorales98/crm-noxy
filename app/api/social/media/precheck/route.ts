import { NextResponse } from "next/server";
import { z } from "zod";
import { mediaService, requireOrg, socialError } from "@/src/lib/social/server";

export const maxDuration = 30;

// Revisa los archivos elegidos ANTES de subir nada y señala cuál no cumple. No toca el almacenamiento ni reserva espacio.
const file = z.object({
  contentType: z.string().min(1).max(64),
  bytes: z.number().int().positive().max(4 * 1024 * 1024 * 1024),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  durationSec: z.number().positive().max(86400).optional(),
});
const body = z.object({
  clientId: z.string().min(1).max(191),
  accountIds: z.array(z.string().min(1).max(191)).min(1).max(10),
  postKind: z.enum(["POST", "REEL", "STORY", "VIDEO"]).optional(),
  files: z.array(file).min(1).max(11), // 11: un archivo de más se informa como «máximo 10», no como dato inválido
});

export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await mediaService().precheck({ orgId: ctx.orgId, ...parsed.data });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudo revisar los archivos");
  }
}
