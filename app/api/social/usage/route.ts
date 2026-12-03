import { NextResponse } from "next/server";
import { mediaService, requireOrg, socialError } from "@/src/lib/social/server";

export async function GET() {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  try {
    const r = await mediaService().usage(ctx.orgId);
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudo leer el espacio usado");
  }
}
