// Validación común de claves, prefijos, rangos y caducidades de almacenamiento (R2 y doble en memoria).
const CONTROL = /[\u0000-\u001f\u007f]/;

export function assertKey(key: string): void {
  if (
    typeof key !== "string" ||
    key.length === 0 ||
    key.length > 1024 ||
    key.startsWith("/") ||
    CONTROL.test(key) ||
    key.split("/").some((seg) => seg === "" || seg === "." || seg === "..")
  ) {
    throw new Error("Clave de almacenamiento inválida.");
  }
}

/** El prefijo de un listado nunca es vacío: siempre se acota a una organización o cliente. */
export function assertPrefix(prefix: string): void {
  if (
    typeof prefix !== "string" ||
    prefix.length === 0 ||
    prefix.length > 1024 ||
    prefix.startsWith("/") ||
    CONTROL.test(prefix) ||
    prefix.split("/").some((seg, i, all) => (seg === "" && i !== all.length - 1) || seg === "." || seg === "..")
  ) {
    throw new Error("Prefijo de almacenamiento inválido: debe ser no vacío y sin segmentos «.» ni «..».");
  }
}

export function assertRange(from: number, to: number): void {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from) {
    throw new Error("Rango de bytes inválido.");
  }
}

export const MAX_PRESIGN_TTL_SECONDS = 604800;

export function assertPresign(bytes: number, ttlSeconds: number): void {
  if (!Number.isInteger(bytes) || bytes <= 0) throw new Error("Los bytes de la subida deben ser un entero positivo.");
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > MAX_PRESIGN_TTL_SECONDS) {
    throw new Error(`La caducidad de la URL debe estar entre 1 y ${MAX_PRESIGN_TTL_SECONDS} segundos.`);
  }
}
