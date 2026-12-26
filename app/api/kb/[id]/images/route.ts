import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/lib/db";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { KB_IMAGE_MAX_BYTES, KB_IMAGE_PROBLEMS, kbImagePath } from "@/src/lib/kb-image";
import { copyKbImage, saveKbImage } from "@/src/lib/kb-image-store";
import { kbScope } from "@/src/lib/kb-session";

const copySchema = z.object({ from: z.string().uuid() });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Sube una imagen a la página (el cuerpo es el archivo) o copia una que ya está en Docs (`{ from }`). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const scope = await kbScope();
  if ("error" in scope) return scope.error;
  const { id } = await params;
  try {
    if (req.headers.get("content-type")?.startsWith("application/json")) {
      const parsed = copySchema.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return fail("Datos inválidos", 400);
      const copy = await copyKbImage(prisma, scope.organizationId, id, parsed.data.from);
      return copy ? NextResponse.json({ src: kbImagePath(copy.id) }) : fail("Esta imagen ya no está disponible", 404);
    }
    if (Number(req.headers.get("content-length") ?? 0) > KB_IMAGE_MAX_BYTES) return fail(KB_IMAGE_PROBLEMS.big, 413);
    const saved = await saveKbImage(prisma, scope.organizationId, id, new Uint8Array(await req.arrayBuffer()));
    if (saved.ok) return NextResponse.json({ src: kbImagePath(saved.id) }, { status: 201 });
    if (saved.reason === "gone") return fail("Este documento ya no existe.", 404);
    return fail(KB_IMAGE_PROBLEMS[saved.reason], saved.reason === "big" ? 413 : 415);
  } catch (error) {
    return jsonFromUnknownError(error, "No se subió la imagen");
  }
}
