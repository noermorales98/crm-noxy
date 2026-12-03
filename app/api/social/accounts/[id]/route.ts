import { NextResponse } from "next/server";
import { disconnectService, requireOrg, socialError } from "@/src/lib/social/server";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const { id } = await params;
  try {
    const r = await disconnectService().disconnect({ orgId: ctx.orgId, role: ctx.role, accountId: id });
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudo desconectar la cuenta");
  }
}
