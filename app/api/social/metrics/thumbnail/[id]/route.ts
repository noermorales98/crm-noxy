import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { requireOrg } from "@/src/lib/social/server";
import { isAllowedThumbnail, THUMBNAIL_MAX_BYTES } from "@/src/lib/social/thumbnail-host";

export const dynamic = "force-dynamic";

// GET /api/social/metrics/thumbnail/:id — Portada de una publicación medida (id de SocialPostMetric), servida por el CRM.
// Sirve para la vista previa y para incrustarla en el PDF (el navegador no deja leer las imágenes de Meta directamente).
// Atada a la organización; solo URLs HTTPS de Meta guardadas por el propio CRM.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const { id } = await params;
  if (!id || id.length > 191) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const row = await prisma.socialPostMetric.findFirst({ where: { id, organizationId: ctx.orgId }, select: { thumbnailUrl: true } });
  if (!row || !isAllowedThumbnail(row.thumbnailUrl)) return NextResponse.json({ error: "Sin portada" }, { status: 404 });
  try {
    const res = await fetch(row.thumbnailUrl!, { signal: AbortSignal.timeout(8000), cache: "no-store", redirect: "error" });
    const type = res.headers.get("content-type") ?? "";
    const size = Number(res.headers.get("content-length") ?? 0);
    if (!res.ok || !type.startsWith("image/") || size > THUMBNAIL_MAX_BYTES) return NextResponse.json({ error: "Portada no disponible" }, { status: 404 });
    const body = await res.arrayBuffer();
    if (body.byteLength > THUMBNAIL_MAX_BYTES) return NextResponse.json({ error: "Portada no disponible" }, { status: 404 });
    return new NextResponse(body, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" } });
  } catch {
    // Las URLs de Meta caducan: la siguiente medición diaria trae una nueva.
    return NextResponse.json({ error: "Portada no disponible" }, { status: 404 });
  }
}
