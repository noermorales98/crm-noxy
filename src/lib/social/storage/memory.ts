import type { StorageProvider } from "./types.ts";

/** Doble en memoria del almacenamiento, para pruebas. Guarda los objetos que se «suben» con `put`. */
export class MemoryStorage implements StorageProvider {
  readonly objects = new Map<string, { data: Buffer; contentType: string }>();
  readonly deleteCalls: string[] = [];
  failDelete = false;

  put(key: string, data: Buffer, contentType: string): void {
    this.objects.set(key, { data, contentType });
  }

  async presignPut(key: string, contentType: string, _bytes: number, ttlSeconds: number) {
    return { url: `memory://upload/${encodeURIComponent(key)}?ttl=${ttlSeconds}`, headers: { "content-type": contentType } };
  }

  async head(key: string) {
    const o = this.objects.get(key);
    return o ? { bytes: o.data.length, contentType: o.contentType } : null;
  }

  async getRange(key: string, from: number, to: number): Promise<Buffer> {
    const o = this.objects.get(key);
    if (!o) throw new Error(`No existe ${key}`);
    return o.data.subarray(from, to + 1);
  }

  async delete(key: string): Promise<void> {
    this.deleteCalls.push(key);
    if (this.failDelete) throw new Error("Almacenamiento no disponible");
    this.objects.delete(key);
  }

  async list(prefix: string) {
    return [...this.objects.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, o]) => ({ key, bytes: o.data.length }));
  }
}
