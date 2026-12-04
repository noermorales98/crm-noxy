// @ts-expect-error Node runner requires an explicit extension.
import { crossedThresholds, thresholdsToClear, wouldExceed, type Threshold } from "./rules/quota.ts";

export type MediaRow = { id: string; organizationId: string; postId: string | null; bytes: number; deletedAt: Date | null };
export interface QuotaTx {
  sumBytes(orgId: string): Promise<number>;
  retainedBy(orgId: string): Promise<{ postId: string | null; bytes: number }[]>;
  createMedia(input: { organizationId: string; contentClientId: string; r2Key: string; url: string; contentType: string; bytes: number; kind?: "IMAGE" | "VIDEO" }): Promise<{ id: string }>;
  markDeleted(orgId: string, mediaId: string, at: Date): Promise<number | null>;
  activeThresholds(orgId: string): Promise<Threshold[]>;
  insertAlert(orgId: string, threshold: Threshold): Promise<boolean>;
  deleteAlerts(orgId: string, thresholds: Threshold[]): Promise<void>;
}
export interface QuotaStore {
  /** Lectura directa del uso, sin bloqueo: para la barra de espacio. */
  readUsage(orgId: string): Promise<number>;
  withOrgLock<T>(orgId: string, fn: (tx: QuotaTx) => Promise<T>): Promise<T>;
  notify(input: { organizationId: string; title: string; body: string; link: string }): Promise<void>;
}
export type QuotaDeps = { store: QuotaStore; sendEmail: (m: { to: string; subject: string; html: string }) => Promise<unknown>; maxBytes: number; contactEmail: string; now?: () => Date; alertTimeoutMs?: number; onError?: (where: string, e: unknown) => void };
export type ReserveInput = { orgId: string; contentClientId: string; r2Key: string; url: string; contentType: string; bytes: number; kind?: "IMAGE" | "VIDEO" };
export type ReserveResult = { ok: true; mediaId: string } | { ok: false; free: number; retainedBy: { postId: string | null; bytes: number }[] };

const fmtGb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/**
 * Cuota de almacenamiento por organización. Toda lectura y escritura del uso ocurre dentro de
 * `store.withOrgLock`, que serializa por organización: así dos reservas simultáneas no rebasan el tope
 * y un umbral cruzado avisa una sola vez.
 */
export class QuotaService {
  private readonly d: QuotaDeps;
  constructor(deps: QuotaDeps) {
    this.d = deps;
  }

  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/quota] ${w}:`, err instanceof Error ? err.message : "error")))(where, e);
  }

  async getUsage(orgId: string): Promise<{ used: number; max: number; percent: number }> {
    const used = await this.d.store.readUsage(orgId);
    return { used, max: this.d.maxBytes, percent: (used / this.d.maxBytes) * 100 };
  }

  async reserve(i: ReserveInput): Promise<ReserveResult> {
    if (!Number.isInteger(i.bytes) || i.bytes <= 0) throw new Error("Los bytes de la subida deben ser un entero positivo.");
    const max = this.d.maxBytes;
    const outcome = await this.d.store.withOrgLock(i.orgId, async (tx) => {
      const used = await tx.sumBytes(i.orgId);
      if (wouldExceed(used, i.bytes, max)) {
        return { ok: false as const, free: Math.max(0, max - used), retainedBy: await tx.retainedBy(i.orgId) };
      }
      const media = await tx.createMedia({
        organizationId: i.orgId,
        contentClientId: i.contentClientId,
        r2Key: i.r2Key,
        url: i.url,
        contentType: i.contentType,
        bytes: i.bytes,
        kind: i.kind,
      });
      const active = await tx.activeThresholds(i.orgId);
      const crossed = crossedThresholds((used / max) * 100, ((used + i.bytes) / max) * 100, active);
      const fresh: Threshold[] = [];
      for (const t of crossed) if (await tx.insertAlert(i.orgId, t)) fresh.push(t);
      return { ok: true as const, mediaId: media.id, fresh, used: used + i.bytes };
    });
    if (!outcome.ok) return outcome;
    for (const t of outcome.fresh) await this.alert(i.orgId, t, outcome.used);
    return { ok: true, mediaId: outcome.mediaId };
  }

  /** Libera el espacio de una fila (ya borrado el archivo) y reinicia los avisos que dejan de aplicar. */
  async release(orgId: string, mediaId: string): Promise<void> {
    const now = this.d.now?.() ?? new Date();
    await this.d.store.withOrgLock(orgId, async (tx) => {
      const freed = await tx.markDeleted(orgId, mediaId, now);
      if (freed === null) return;
      const used = await tx.sumBytes(orgId);
      const clear = thresholdsToClear((used / this.d.maxBytes) * 100, await tx.activeThresholds(orgId));
      if (clear.length) await tx.deleteAlerts(orgId, clear);
    });
  }

  /** Aviso en la app y por correo. Ninguno de los dos puede romper la subida: se registra y se sigue. */
  private async alert(orgId: string, threshold: Threshold, used: number): Promise<void> {
    const title = `Espacio de medios al ${threshold} %`;
    const body = `Usas ${fmtGb(used)} de ${fmtGb(this.d.maxBytes)} (${Math.round((used / this.d.maxBytes) * 100)} %). Libera espacio publicando o descartando imágenes pendientes.`;
    const limit = <T>(p: Promise<T>) =>
      Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("tiempo de espera agotado")), this.d.alertTimeoutMs ?? 8000).unref())]);
    try {
      await limit(this.d.store.notify({ organizationId: orgId, title, body, link: "/contenido/social" }));
    } catch (e) {
      this.report("notification", e);
    }
    try {
      await limit(
        this.d.sendEmail({
          to: this.d.contactEmail,
          subject: title,
          html: `<p>${body}</p><p><a href="${process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.noxthy.co"}/contenido/social">Abrir Social Hub</a></p>`,
        }),
      );
    } catch (e) {
      this.report("email", e);
    }
  }
}
