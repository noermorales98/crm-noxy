import { NextResponse } from "next/server";
import { z } from "zod";
import { metricsCollector, requireOrg, socialError } from "@/src/lib/social/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const body = z.object({ clientId: z.string().min(1).max(191) });

// POST /api/social/metrics/refresh — «Actualizar ahora»: vuelve a leer las estadísticas de las cuentas de una marca.
// Solo LEE de Meta (GET). Una cuenta medida hace menos de 10 minutos se rechaza con 429 para no agotar el límite de la red.
export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await metricsCollector().runFor(ctx.orgId, parsed.data.clientId);
    if (r.accounts === 0) return NextResponse.json({ error: "Ya se actualizó hace menos de 10 minutos, o la marca no tiene cuentas conectadas." }, { status: 429, headers: { "Retry-After": "600" } });
    return NextResponse.json({ accounts: r.accounts, measured: r.measured, failed: r.failed }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return socialError(e, "No se pudo actualizar");
  }
}
