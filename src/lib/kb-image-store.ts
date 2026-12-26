import type { PrismaClient } from "@prisma/client";
import { checkKbImage, kbImagePath, type KbImageProblem } from "./kb-image.ts";
import { KB_LIVE } from "./kb-live.ts";

type Db = Pick<PrismaClient, "kbImage" | "kbPage">;
export type KbImageFile = { id: string; contentType: string; content: Uint8Array };

const isOpen = async (db: Db, organizationId: string, pageId: string) =>
  (await db.kbPage.count({ where: { ...KB_LIVE, id: pageId, organizationId, isFolder: false } })) > 0;

export async function saveKbImage(db: Db, organizationId: string, pageId: string, bytes: Uint8Array): Promise<{ ok: true; id: string } | { ok: false; reason: KbImageProblem | "gone" }> {
  const checked = checkKbImage(bytes);
  if (!checked.ok) return checked;
  if (!(await isOpen(db, organizationId, pageId))) return { ok: false, reason: "gone" };
  const image = await db.kbImage.create({
    data: { organizationId, pageId, contentType: checked.contentType, size: bytes.byteLength, content: new Uint8Array(bytes) },
    select: { id: true },
  });
  return { ok: true, id: image.id };
}

/** Al pegar en otra página, la imagen se copia: así cada una vive y se borra con la suya. */
export async function copyKbImage(db: Db, organizationId: string, pageId: string, imageId: string): Promise<{ id: string } | null> {
  const image = await db.kbImage.findFirst({ where: { id: imageId, organizationId, page: KB_LIVE }, select: { id: true, pageId: true, contentType: true, size: true, content: true } });
  if (!image) return null;
  if (image.pageId === pageId) return { id: image.id };
  if (!(await isOpen(db, organizationId, pageId))) return null;
  return db.kbImage.create({ data: { organizationId, pageId, contentType: image.contentType, size: image.size, content: image.content }, select: { id: true } });
}

/** `pageId` es obligatorio al leer desde un enlace: solo se abre una imagen de la página que ese enlace enseña, y que siga en su texto. */
export const readKbImage = (db: Db, organizationId: string, imageId: string, pageId?: string): Promise<KbImageFile | null> =>
  db.kbImage.findFirst({ where: { id: imageId, organizationId, ...(pageId === undefined ? { page: KB_LIVE } : { pageId, page: { ...KB_LIVE, content: { contains: kbImagePath(imageId) } } }) }, select: { id: true, contentType: true, content: true } });

/** Se pregunta siempre al servidor antes de reutilizarla: al apagar un enlace deja de verse también en quien ya la tenía. */
export function kbImageResponse(image: KbImageFile | null, req: Request): Response {
  if (!image) return Response.json({ error: "Esta imagen ya no está disponible" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const headers = {
    ETag: `"${image.id}"`,
    "Cache-Control": "private, no-cache",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
  };
  if (req.headers.get("if-none-match") === headers.ETag) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(image.content), { headers: { ...headers, "Content-Type": image.contentType, "Content-Length": String(image.content.byteLength), "Content-Disposition": "inline" } });
}
