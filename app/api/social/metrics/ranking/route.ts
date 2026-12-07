import { NextResponse } from "next/server";
import { z } from "zod";
import { isSortKey } from "@/src/lib/social/metrics-ranking";
import { periodFromDates } from "@/src/lib/social/metrics-report";
import { metricsRead, requireOrg, socialError } from "@/src/lib/social/server";

export const dynamic = "force-dynamic";
const query = z.object({ clientId: z.string().min(1).max(191), orden: z.string().max(20).optional(), desde: z.string().max(10).optional(), hasta: z.string().max(10).optional() });

// GET /api/social/metrics/ranking?clientId=…&orden=views — Publicaciones medidas de una marca y estado de medición de sus cuentas.
// Con &desde=AAAA-MM-DD&hasta=AAAA-MM-DD, solo lo publicado en ese rango. Solo lee lo que el CRM ya guardó; no llama a Meta.
export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const sort = isSortKey(parsed.data.orden) ? parsed.data.orden : "views";
  const period = parsed.data.desde || parsed.data.hasta ? periodFromDates(parsed.data.desde, parsed.data.hasta) : null;
  if ((parsed.data.desde || parsed.data.hasta) && !period) return NextResponse.json({ error: "Rango de fechas inválido" }, { status: 400 });
  try {
    const r = await metricsRead().ranking(ctx.orgId, parsed.data.clientId, sort, 50, period);
    return NextResponse.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return socialError(e, "No se pudieron leer las estadísticas");
  }
}
