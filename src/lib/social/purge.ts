import type { AuditData, AuditEvent } from "./disconnect";
import type { StorageProvider } from "./storage/types";

/** El almacenamiento falló al purgar: el borrado del cliente se aborta y el reintento retoma. */
export class StoragePurgeError extends Error {
  constructor() {
    super("No se pudieron borrar los archivos del almacenamiento. El cliente no se eliminó; intenta de nuevo en unos minutos.");
    this.name = "StoragePurgeError";
  }
}

export interface PurgeDeps {
  db: { activeMedia(orgId: string, clientId: string): Promise<{ id: string; r2Key: string }[]> };
  storage: StorageProvider;
  quota: { release(orgId: string, mediaId: string): Promise<unknown> };
  audit: (orgId: string, event: AuditEvent, data: AuditData) => Promise<void>;
  onError?: (where: string, e: unknown) => void;
}

/** Antes de borrar un cliente de contenido: elimina sus archivos (y libera el espacio) para no dejar huérfanos en el bucket. */
export class ClientPurger {
  private readonly d: PurgeDeps;
  constructor(deps: PurgeDeps) {
    this.d = deps;
  }

  async purgeClientMedia(orgId: string, clientId: string): Promise<{ deletedMedia: number }> {
    const done = new Set<string>();
    try {
      for (const m of await this.d.db.activeMedia(orgId, clientId)) {
        await this.d.storage.delete(m.r2Key);
        await this.d.quota.release(orgId, m.id);
        done.add(m.r2Key);
      }
      // Archivos bajo el prefijo del cliente sin fila (reservas rotas, restos de intentos fallidos).
      for (const o of await this.d.storage.list(`social/${orgId}/${clientId}/`)) {
        if (done.has(o.key)) continue;
        await this.d.storage.delete(o.key);
        done.add(o.key);
      }
    } catch (e) {
      (this.d.onError ?? ((w, err) => console.error(`[social/purge] ${w}:`, err instanceof Error ? err.name : "error")))("purge", e);
      throw new StoragePurgeError();
    }
    if (done.size > 0) {
      try {
        await this.d.audit(orgId, "CLIENT_PURGED", { detail: { contentClientId: clientId, deletedMedia: done.size } });
      } catch (e) {
        (this.d.onError ?? (() => {}))("audit", e);
      }
    }
    return { deletedMedia: done.size };
  }
}
