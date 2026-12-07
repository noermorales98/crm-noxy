import { NextResponse } from "next/server";
import { z } from "zod";
import { isReportDays, periodFromDates } from "@/src/lib/social/metrics-report";
import { metricsRead, requireOrg, socialError } from "@/src/lib/social/server";

export const dynamic = "force-dynamic";
const query = z.object({ clientId: z.string().min(1).max(191), dias: z.coerce.number().int().optional(), desde: z.string().max(10).optional(), hasta: z.string().max(10).optional() });

// GET /api/social/metrics/report?clientId=…&dias=30 — Reporte de un periodo (7, 30 o 90 días), o de uno a medida con
// &desde=AAAA-MM-DD&hasta=AAAA-MM-DD (días UTC, ambos incluidos). Solo lee lo que el CRM ya guardó.
export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const custom = parsed.data.desde || parsed.data.hasta ? periodFromDates(parsed.data.desde, parsed.data.hasta) : null;
  if ((parsed.data.desde || parsed.data.hasta) && !custom) return NextResponse.json({ error: "Rango de fechas inválido" }, { status: 400 });
  const days = custom ?? (isReportDays(parsed.data.dias) ? parsed.data.dias : 30);
  try {
    const r = await metricsRead().report(ctx.orgId, parsed.data.clientId, days);
    return NextResponse.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return socialError(e, "No se pudo generar el reporte");
  }
}
