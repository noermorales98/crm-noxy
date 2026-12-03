import { NextResponse } from "next/server";
import { publisher, requireOrg, socialError } from "@/src/lib/social/server";

export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const { id } = await params;
  try {
    const r = await publisher().publish(ctx.orgId, id);
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudo publicar");
  }
}
