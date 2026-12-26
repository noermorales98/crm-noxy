import { prisma } from "@/src/lib/db";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { kbImageResponse, readKbImage } from "@/src/lib/kb-image-store";
import { kbScope } from "@/src/lib/kb-session";

/** Una imagen de Docs, para el equipo. */
export async function GET(req: Request, { params }: { params: Promise<{ imageId: string }> }) {
  const scope = await kbScope();
  if ("error" in scope) return scope.error;
  try {
    return kbImageResponse(await readKbImage(prisma, scope.organizationId, (await params).imageId), req);
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo abrir la imagen");
  }
}
