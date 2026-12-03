import { NextResponse } from "next/server";
import { metaCallbacks } from "@/src/lib/social/server";

export const maxDuration = 60;

const MAX_BODY = 8 * 1024;

// Público: la única autenticación es la firma del signed_request con el secreto de la app (constitución #18).
export async function POST(req: Request) {
  try {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
    const raw = await req.text();
    if (Buffer.byteLength(raw) > MAX_BODY) return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
    const signed = new URLSearchParams(raw).get("signed_request") ?? "";
    const r = await metaCallbacks().dataDeletion(signed);
    return NextResponse.json(r.body, { status: r.status });
  } catch {
    return NextResponse.json({ error: "No se pudo procesar la solicitud" }, { status: 500 });
  }
}
