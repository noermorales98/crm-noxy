import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { connectService, requireOrg } from "@/src/lib/social/server";

const query = z.object({ clientId: z.string().min(1).max(191) });

export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await connectService().list(ctx.orgId, parsed.data.clientId);
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudieron leer las cuentas");
  }
}
