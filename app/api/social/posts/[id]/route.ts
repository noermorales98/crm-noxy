import { NextResponse } from "next/server";
import { publisher, requireOrg, socialError } from "@/src/lib/social/server";

// DELETE /api/social/posts/:id — borra una publicación: cancela una programada, o borra una ya publicada en las redes,
// en R2 y en el CRM. `?scope=crm` la borra solo del CRM y de R2 (no toca las redes).
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const { id } = await params;
  if (!id || id.length > 191) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const scope = new URL(req.url).searchParams.get("scope");
    const r = await publisher().deletePost(ctx.orgId, id, { network: scope !== "crm", by: ctx.userId });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudo borrar la publicación");
  }
}
