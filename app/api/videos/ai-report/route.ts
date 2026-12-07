import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { completeWithAi, resolveRequestedModelId } from "@/src/lib/ai-completion";
import { AI_REPORT_SYSTEM, buildAiReportPrompt, parseAiReport } from "@/src/lib/video-ai";

const body = z.object({
  clientName: z.string().trim().min(1).max(120),
  periodLabel: z.string().trim().min(1).max(120),
  stats: z.string().trim().min(1).max(6000),
});

// POST /api/videos/ai-report — Resumen para el cliente e ideas, escritos por la IA del CRM a partir de las cifras del periodo.
// Devuelve { summary, ideas[] }. No guarda nada.
export async function POST(req: Request) {
  const session = await auth();
  const organizationId = (session as { currentOrganizationId?: string | null } | null)?.currentOrganizationId;
  if (!session?.user?.id || !organizationId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const modelId = await resolveRequestedModelId(organizationId, session.user.id, null);
    const raw = await completeWithAi({ orgId: organizationId, modelId, systemPrompt: AI_REPORT_SYSTEM, userPrompt: buildAiReportPrompt(parsed.data), maxTokens: 900, maxOutputChars: 6000 });
    const report = parseAiReport(raw);
    if (!report) return NextResponse.json({ error: "La IA no respondió en el formato esperado. Inténtalo de nuevo." }, { status: 502 });
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error de IA";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
