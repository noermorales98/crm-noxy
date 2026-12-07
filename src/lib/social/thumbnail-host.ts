// Qué miniaturas puede servir el CRM a través de su propia ruta. Puro: sin red.
// Solo HTTPS y solo los servidores de imágenes de Meta; así la ruta nunca se convierte en un proxy hacia cualquier sitio.
const META_HOSTS = [".fbcdn.net", ".cdninstagram.com"];

export function isAllowedThumbnail(url: string | null | undefined): boolean {
  if (!url) return false;
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  return META_HOSTS.some((h) => host.endsWith(h));
}

export const THUMBNAIL_MAX_BYTES = 5 * 1024 * 1024;
