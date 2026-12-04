import type { StorageProvider } from "./types.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { assertKey, assertPrefix, assertPresign, assertRange } from "./keys.ts";

/** Doble en memoria del almacenamiento, para pruebas. Guarda los objetos que se «suben» con `put`. */
export class MemoryStorage implements StorageProvider {
  readonly objects = new Map<string, { data: Buffer; contentType: string; at: Date }>();
  readonly deleteCalls: string[] = [];
  failDelete = false;

  put(key: string, data: Buffer, contentType: string, at: Date = new Date()): void {
    this.objects.set(key, { data, contentType, at });
  }

  async presignPut(key: string, contentType: string, bytes: number, ttlSeconds: number): Promise<{ url: string; headers: Record<string, string> }> {
    assertKey(key);
    assertPresign(bytes, ttlSeconds);
    return { url: `memory://upload/${encodeURIComponent(key)}?ttl=${ttlSeconds}`, headers: { "content-type": contentType } };
  }

  async head(key: string) {
    assertKey(key);
    const o = this.objects.get(key);
    return o ? { bytes: o.data.length, contentType: o.contentType } : null;
  }

  async getRange(key: string, from: number, to: number): Promise<Buffer> {
    assertKey(key);
    assertRange(from, to);
    const o = this.objects.get(key);
    if (!o) throw new Error(`No existe ${key}`);
    if (from >= o.data.length) throw new Error("Rango de bytes fuera del objeto.");
    return o.data.subarray(from, to + 1);
  }

  async delete(key: string): Promise<void> {
    assertKey(key);
    this.deleteCalls.push(key);
    if (this.failDelete) throw new Error("Almacenamiento no disponible");
    this.objects.delete(key);
  }

  async list(prefix: string) {
    assertPrefix(prefix);
    return [...this.objects.entries()]
      .filter(([k]) => k.startsWith(prefix))
      .map(([key, o]) => ({ key, bytes: o.data.length, lastModified: o.at }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }
}
