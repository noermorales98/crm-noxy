import { prisma } from "@/src/lib/db";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { kbImageResponse, readKbImage } from "@/src/lib/kb-image-store";
import { ShareAccessError, assertSharePageAccess } from "@/src/lib/kb-share-access";

/** Una imagen de una página compartida: el enlace tiene que estar encendido, enseñar esa página y la imagen ser de ella. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; pageId: string; imageId: string }> }) {
  const { token, pageId, imageId } = await params;
  try {
    const { share } = await assertSharePageAccess(token, pageId, "READER");
    return kbImageResponse(await readKbImage(prisma, share.organizationId, imageId, pageId), req);
  } catch (error) {
    if (error instanceof ShareAccessError) return kbImageResponse(null, req);
    return jsonFromUnknownError(error, "No se pudo abrir la imagen");
  }
}
