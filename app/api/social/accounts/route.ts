import { NextResponse } from "next/server";
import { z } from "zod";
import { connectService, requireOrg, socialError } from "@/src/lib/social/server";

const query = z.object({ clientId: z.string().min(1).max(191) });

export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await connectService({ needsMeta: false }).list(ctx.orgId, parsed.data.clientId);
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return socialError(e, "No se pudieron leer las cuentas");
  }
}
