// Contrato de almacenamiento de medios (T008). R2 en producción; un doble en memoria en pruebas.
export interface StorageProvider {
  presignPut(key: string, contentType: string, bytes: number, ttlSeconds: number): Promise<{ url: string; headers: Record<string, string> }>;
  head(key: string): Promise<{ bytes: number; contentType: string } | null>;
  getRange(key: string, from: number, to: number): Promise<Buffer>;
  /** Idempotente: borrar algo que no existe no falla. */
  delete(key: string): Promise<void>;
  /** `lastModified` es `null` si el almacenamiento no la informó o llegó ilegible: nunca se interpreta como «antiguo». */
  list(prefix: string): Promise<{ key: string; bytes: number; lastModified: Date | null }[]>;
}
