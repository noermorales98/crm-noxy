import { NextResponse } from "next/server";
import { z } from "zod";
import { isReportDays } from "@/src/lib/social/metrics-report";
import { metricsRead, requireOrg, socialError } from "@/src/lib/social/server";

export const dynamic = "force-dynamic";
const query = z.object({ clientId: z.string().min(1).max(191), dias: z.coerce.number().int().optional() });

// GET /api/social/metrics/report?clientId=…&dias=30 — Reporte de un periodo (7, 30 o 90 días). Solo lee lo que el CRM ya guardó.
export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const days = isReportDays(parsed.data.dias) ? parsed.data.dias : 30;
  try {
    const r = await metricsRead().report(ctx.orgId, parsed.data.clientId, days);
    return NextResponse.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return socialError(e, "No se pudo generar el reporte");
  }
}
