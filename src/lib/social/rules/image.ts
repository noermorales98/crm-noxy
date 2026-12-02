// Reglas de imagen por red (T003). Pura: sin red ni base de datos.
// Límites verificados contra la documentación de Meta el 2026-12-02 (spec «Clarifications»):
//   Instagram: solo JPEG, ≤ 8 MB, proporción 4:5 a 1,91:1, ancho ≥ 320 px.
//   Facebook: JPEG o PNG, < 10 MB.
export type SocialNetwork = "INSTAGRAM" | "FACEBOOK";
export type ImageFile = { contentType: string; bytes: number; width: number; height: number };
export type ImageCheck =
  | { ok: true }
  | { ok: false; code: "format" | "size" | "ratio" | "width" | "unreadable"; message: string };

const MB = 1024 * 1024;
export const INSTAGRAM_MAX_BYTES = 8 * MB;
export const FACEBOOK_MAX_BYTES_EXCLUSIVE = 10 * MB;
export const INSTAGRAM_MIN_WIDTH = 320;
const RATIO_MIN = 4 / 5;
const RATIO_MAX = 1.91;
const EPS = 1e-9;

const fail = (code: Exclude<ImageCheck, { ok: true }>["code"], message: string): ImageCheck => ({ ok: false, code, message });

export function validateImage(file: ImageFile, networks: SocialNetwork[]): ImageCheck {
  if (networks.length === 0) return fail("unreadable", "Elige al menos una cuenta destino.");
  if (!Number.isFinite(file.width) || !Number.isFinite(file.height) || file.width <= 0 || file.height <= 0) {
    return fail("unreadable", "No se pudo leer la imagen. Prueba con otro archivo JPEG o PNG.");
  }
  const type = file.contentType.toLowerCase();
  const instagram = networks.includes("INSTAGRAM");

  if (instagram) {
    if (type !== "image/jpeg") return fail("format", "Instagram solo acepta JPEG. Exporta la imagen en formato JPEG.");
    if (file.bytes > INSTAGRAM_MAX_BYTES) return fail("size", "Instagram admite hasta 8 MB. Comprime la imagen.");
    if (file.width < INSTAGRAM_MIN_WIDTH) return fail("width", "Instagram pide un ancho mínimo de 320 px. Usa una imagen más grande.");
    const ratio = file.width / file.height;
    if (ratio < RATIO_MIN - EPS || ratio > RATIO_MAX + EPS) {
      return fail("ratio", "Instagram acepta proporciones de 4:5 a 1,91:1. Recorta la imagen a una proporción dentro de ese rango.");
    }
  }
  if (networks.includes("FACEBOOK")) {
    if (type !== "image/jpeg" && type !== "image/png") return fail("format", "Facebook acepta imágenes JPEG o PNG.");
    if (file.bytes >= FACEBOOK_MAX_BYTES_EXCLUSIVE) return fail("size", "Facebook pide imágenes de menos de 10 MB. Comprime la imagen.");
  }
  return { ok: true };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Dimensiones desde los primeros bytes de un JPEG o PNG; `null` si no se pueden leer. */
export function readImageSize(head: Buffer): { width: number; height: number; type: "jpeg" | "png" } | null {
  if (head.length >= 24 && PNG_SIGNATURE.every((byte, i) => head[i] === byte) && head.toString("ascii", 12, 16) === "IHDR") {
    const width = head.readUInt32BE(16);
    const height = head.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height, type: "png" } : null;
  }
  if (head.length >= 4 && head[0] === 0xff && head[1] === 0xd8) {
    let i = 2;
    while (i + 4 <= head.length) {
      if (head[i] !== 0xff) return null;
      const marker = head[i + 1];
      if (marker === 0xff) { i += 1; continue; } // relleno
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      const length = head.readUInt16BE(i + 2);
      if (isSof) {
        if (i + 9 > head.length) return null;
        const height = head.readUInt16BE(i + 5);
        const width = head.readUInt16BE(i + 7);
        return width > 0 && height > 0 ? { width, height, type: "jpeg" } : null;
      }
      if (length < 2) return null;
      i += 2 + length;
    }
  }
  return null;
}
