/** Reglas de las imágenes de Docs que valen en la pantalla y en el servidor. */
export const KB_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
export const KB_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

export type KbImageProblem = "type" | "big" | "empty";
export const KB_IMAGE_PROBLEMS: Record<KbImageProblem, string> = {
  type: "Solo se pueden subir imágenes PNG, JPG, WebP o GIF",
  big: "La imagen pasa de 4 MB. Hazla más pequeña y súbela otra vez",
  empty: "El archivo está vacío",
};

const starts = (bytes: Uint8Array, signature: readonly number[], at = 0) => signature.every((byte, i) => bytes[at + i] === byte);

/** El tipo se mira en el contenido: el nombre y lo que diga el navegador se pueden falsear. */
export function kbImageType(bytes: Uint8Array): string | null {
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts(bytes, [0x47, 0x49, 0x46, 0x38]) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) return "image/gif";
  if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

export function checkKbImage(bytes: Uint8Array): { ok: true; contentType: string } | { ok: false; reason: KbImageProblem } {
  if (bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (bytes.byteLength > KB_IMAGE_MAX_BYTES) return { ok: false, reason: "big" };
  const contentType = kbImageType(bytes);
  return contentType ? { ok: true, contentType } : { ok: false, reason: "type" };
}

const INTERNAL = /^\/api\/kb\/images\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
export const kbImagePath = (id: string) => `/api/kb/images/${id}`;
/** El id de una imagen subida al CRM; `null` si la dirección es de fuera. */
export const kbImageId = (src: string) => INTERNAL.exec(src)?.[1] ?? null;

/** Dirección con la que la ve quien mira: por un enlace, la ruta de esa página en ese enlace (`base`). */
export function kbImageSrc(src: string, base?: string): string {
  const id = base ? kbImageId(src) : null;
  return id ? `${base}/${id}` : src;
}
