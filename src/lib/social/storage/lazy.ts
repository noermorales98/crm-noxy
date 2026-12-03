import type { StorageProvider } from "./types.ts";

/** Almacenamiento que se crea al primer uso: así una ruta que a veces no toca archivos no exige la configuración de R2 por adelantado. */
export function lazyStorage(make: () => StorageProvider): StorageProvider {
  let inner: StorageProvider | null = null;
  const get = () => (inner ??= make());
  return {
    presignPut: async (...a) => get().presignPut(...a),
    head: async (...a) => get().head(...a),
    getRange: async (...a) => get().getRange(...a),
    delete: async (...a) => get().delete(...a),
    list: async (...a) => get().list(...a),
  };
}
