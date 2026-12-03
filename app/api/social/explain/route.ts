import { NextResponse } from "next/server";
import { z } from "zod";
import { completeWithAi, resolveRequestedModelId } from "@/src/lib/ai-completion";
import { requireOrg } from "@/src/lib/social/server";

export const maxDuration = 30;

const body = z.object({
  context: z.string().min(1).max(80),
  status: z.number().int().min(0).max(599),
  code: z.string().max(40).optional(),
  missing: z.array(z.string().regex(/^[A-Z0-9_]{2,60}$/)).max(12).optional(),
  detail: z.string().max(300).optional(),
});

const SYSTEM = `Eres un asistente técnico del CRM Noxy. Explicas en español claro, para una persona no técnica, por qué falló una acción del módulo Social Hub (publicar en Instagram y Facebook con Meta y guardar imágenes en Cloudflare R2) y cómo arreglarlo.
Responde con: 1) qué pasó, en una frase; 2) los pasos para arreglarlo, numerados y concretos (dónde hacer clic o qué variable de entorno agregar en Vercel); 3) cómo comprobar que quedó bien.
Máximo 160 palabras. No inventes datos. Nunca pidas ni muestres claves o tokens: solo nombres de variables.`;

export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const d = parsed.data;
  const userPrompt = [
    `Acción: ${d.context}`,
    `Código HTTP: ${d.status}`,
    d.code ? `Código interno: ${d.code}` : "",
    d.missing?.length ? `Variables de entorno que faltan: ${d.missing.join(", ")}` : "",
    d.detail ? `Mensaje mostrado: ${d.detail}` : "",
  ].filter(Boolean).join("\n");
  try {
    const modelId = await resolveRequestedModelId(ctx.orgId, ctx.userId, undefined);
    const text = await completeWithAi({ orgId: ctx.orgId, modelId, systemPrompt: SYSTEM, userPrompt, maxTokens: 500, maxOutputChars: 1500 });
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ error: "La IA no está disponible ahora. Usa los pasos de arriba." }, { status: 502 });
  }
}
