import { NextResponse } from "next/server";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { publisher, requireOrg } from "@/src/lib/social/server";

// DELETE /api/social/posts/:id — cancela una publicación programada (borra el archivo y libera el espacio).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const { id } = await params;
  if (!id || id.length > 191) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await publisher().cancelScheduled(ctx.orgId, id, ctx.userId);
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudo cancelar la publicación");
  }
}
