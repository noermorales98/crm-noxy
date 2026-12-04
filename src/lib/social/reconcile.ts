import type { StorageProvider } from "./storage/types";
import type { AuditData, AuditEvent } from "./disconnect";

// Reconciliación diaria del almacenamiento (T111): lo que hay en R2 contra lo que la base cree que existe.
//  · Un archivo sin dueño (sin fila, o con la fila ya dada de baja) y de más de 24 h se borra.
//  · Una fila sin archivo, sin publicación viva y de más de 24 h libera su espacio.
// La limpieza vive solo aquí (decisión de la dueña: sin regla de ciclo de vida en Cloudflare).

const HOUR_MS = 3_600_000;
export const ORPHAN_AFTER_MS = 24 * HOUR_MS;
const DEFAULT_MAX_DELETES = 100;
const LOOKUP_CHUNK = 200;
const PREFIX = "social/";
/** social/<organización>/<cliente>/<archivo>: solo lo que tiene exactamente esta forma se considera nuestro. */
const KEY_SHAPE = /^social\/([^/]+)\/([^/]+)\/([^/]+)$/;

export type ReconcileRow = { id: string; orgId: string; r2Key: string; deletedAt: Date | null };
export interface ReconcileDb {
  /** Filas (de cualquier estado) de esas claves exactas. */
  rowsByKeys(keys: string[]): Promise<ReconcileRow[]>;
  /** Filas sin dar de baja, anteriores a `cutoff`, que no pertenecen a una publicación viva (sin publicación o en borrador). */
  unattachedRows(cutoff: Date, limit: number): Promise<{ id: string; orgId: string; r2Key: string; bytes: number }[]>;
}
export type ReconcileDeps = {
  db: ReconcileDb;
  storage: StorageProvider;
  /** Da de baja la fila y libera su espacio (la cuota). */
  release: (orgId: string, mediaId: string) => Promise<void>;
  audit: (orgId: string, event: AuditEvent, data: AuditData) => Promise<void>;
  now?: () => Date;
  maxDeletes?: number;
  onError?: (where: string, e: unknown) => void;
};
export type ReconcileResult = { listed: number; deleted: number; freedBytes: number; released: number; remaining: boolean };

export class Reconcile {
  private readonly d: ReconcileDeps;
  constructor(deps: ReconcileDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/reconcile] ${w}:`, err instanceof Error ? err.name : "error")))(where, e);
  }

  async run(): Promise<ReconcileResult> {
    const now = this.now();
    const cutoff = new Date(now.getTime() - ORPHAN_AFTER_MS);
    // Si el listado falla, la excepción sale y no se borra nada: sin lista completa no se sabe qué sobra.
    const objects = await this.d.storage.list(PREFIX);
    const out: ReconcileResult = { listed: objects.length, deleted: 0, freedBytes: 0, released: 0, remaining: false };

    const rows = new Map<string, ReconcileRow>();
    for (let i = 0; i < objects.length; i += LOOKUP_CHUNK) {
      for (const r of await this.d.db.rowsByKeys(objects.slice(i, i + LOOKUP_CHUNK).map((o) => o.key))) rows.set(r.r2Key, r);
    }
    const orphans = objects
      .filter((o) => {
        const row = rows.get(o.key);
        if (row && row.deletedAt === null) return false; // su fila sigue viva
        if (!KEY_SHAPE.test(o.key)) return false; // no es nuestro: no se toca
        return o.lastModified !== null && o.lastModified.getTime() < cutoff.getTime(); // sin fecha o reciente: se deja
      })
      .sort((a, b) => (a.lastModified as Date).getTime() - (b.lastModified as Date).getTime());

    const max = this.d.maxDeletes ?? DEFAULT_MAX_DELETES;
    out.remaining = orphans.length > max;
    for (const o of orphans.slice(0, max)) {
      try {
        await this.d.storage.delete(o.key);
      } catch (e) {
        this.report("delete", e);
        continue;
      }
      out.deleted++;
      out.freedBytes += o.bytes;
      const orgId = KEY_SHAPE.exec(o.key)?.[1] as string;
      await this.d.audit(orgId, "STORAGE_RECONCILED", { detail: { motivo: "archivo sin dueño de más de 24 h", key: o.key, bytes: o.bytes } }).catch((e) => this.report("audit", e));
    }

    // Filas sin archivo: se comparan contra el listado completo de arriba.
    const present = new Set(objects.map((o) => o.key));
    for (const r of await this.d.db.unattachedRows(cutoff, max)) {
      if (present.has(r.r2Key)) continue;
      try {
        await this.d.release(r.orgId, r.id);
      } catch (e) {
        this.report("release", e);
        continue;
      }
      out.released++;
      await this.d.audit(r.orgId, "STORAGE_RECONCILED", { targetId: r.id, detail: { motivo: "registro sin archivo de más de 24 h", bytes: r.bytes } }).catch((e) => this.report("audit", e));
    }
    return out;
  }
}
