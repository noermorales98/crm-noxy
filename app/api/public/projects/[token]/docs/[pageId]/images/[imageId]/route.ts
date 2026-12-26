import { prisma } from "@/src/lib/db";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { kbImageResponse, readKbImage } from "@/src/lib/kb-image-store";
import { getPublicProjectByToken, isPageInProjectDocs } from "@/src/lib/project-public";

/** Una imagen de un documento de un proyecto público: mismas reglas que el documento. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; pageId: string; imageId: string }> }) {
  const { token, pageId, imageId } = await params;
  try {
    const project = await getPublicProjectByToken(token);
    const visible = project && (await isPageInProjectDocs({ projectId: project.id, organizationId: project.organizationId, pageId }));
    return kbImageResponse(visible ? await readKbImage(prisma, project.organizationId, imageId, pageId) : null, req);
  } catch (error) {
    return jsonFromUnknownError(error, "No se pudo abrir la imagen");
  }
}
