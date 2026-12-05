// Recolección diaria de estadísticas de Instagram y Facebook (entrega 1 de Contenido conectado).
// SOLO LECTURA: usa `MetaInsights` (únicamente GET). Cuelga del reloj diario existente; no añade ningún cron.
// Publicar nunca depende de medir: una cuenta sin permiso de estadísticas solo cambia su estado de medición.
// @ts-expect-error Node runner requires an explicit extension.
import { hasInsightsScope, isDue, type MetricsStatus, type PostNumbers } from "./metrics-rules.ts";
import type { AccountNumbers, Fail, MediaItem, MediaNumbers, MetaInsights, Network } from "./providers/meta-insights.ts";

export type MetricsAccount = { id: string; orgId: string; clientId: string; network: string; externalId: string; tokenEnc: string | null; scopes: string | null };
export type StoredPost = { externalId: string; publishedAt: Date; measuredAt: Date | null };
export interface MetricsDb {
  /** Cuentas CONNECTED sin medir desde `notCheckedSince` (o nunca), las más atrasadas primero. Sin este corte la pasada nunca converge. */
  accountsToMeasure(limit: number, notCheckedSince: Date): Promise<MetricsAccount[]>;
  setStatus(orgId: string, accountId: string, status: MetricsStatus, at: Date): Promise<void>;
  /** CONNECTED → RECONNECT_NEEDED (la misma marca que usa la revisión diaria del acceso). */
  flagReconnect(orgId: string, accountId: string): Promise<void>;
  /** Una foto por cuenta y día: repetir el mismo día actualiza, no duplica. */
  saveDaily(orgId: string, accountId: string, day: Date, n: AccountNumbers): Promise<void>;
  storedPosts(orgId: string, accountId: string, externalIds: string[]): Promise<StoredPost[]>;
  /** Una fila por publicación remota (única por cuenta + id remoto); manda el dato más reciente. */
  savePost(orgId: string, a: MetricsAccount, item: MediaItem, n: PostNumbers, at: Date): Promise<void>;
}
export type CollectorDeps = {
  db: MetricsDb;
  insights: Pick<MetaInsights, "readAccount" | "listMedia" | "readMedia">;
  open: (box: string) => string | null;
  now?: () => Date;
  maxAccounts?: number;
  maxPostsPerAccount?: number;
  mediaLimit?: number;
  onError?: (where: string, e: unknown) => void;
};
export type CollectorResult = { accounts: number; measured: number; skipped: number; remaining: boolean };

/** Una cuenta medida hace menos de esto no vuelve a entrar en la pasada (el reloj corre cada 5 min; la marca diaria la pone el cron). */
export const RECHECK_AFTER_MS = 20 * 3_600_000;
export const DEFAULT_MAX_ACCOUNTS = 10;
export const DEFAULT_MAX_POSTS = 25;
export const DEFAULT_MEDIA_LIMIT = 50;

const utcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export class MetricsCollector {
  private readonly d: CollectorDeps;
  constructor(deps: CollectorDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/metrics] ${w}:`, err instanceof Error ? err.name : "error")))(where, e);
  }

  async run(): Promise<CollectorResult> {
    const out: CollectorResult = { accounts: 0, measured: 0, skipped: 0, remaining: false };
    const max = this.d.maxAccounts ?? DEFAULT_MAX_ACCOUNTS;
    const accounts = await this.d.db.accountsToMeasure(max + 1, new Date(this.now().getTime() - RECHECK_AFTER_MS));
    out.remaining = accounts.length > max;
    for (const a of accounts.slice(0, max)) {
      out.accounts++;
      try {
        const stop = await this.one(a, out);
        if (stop) {
          // La red limita las consultas: lo guardado se conserva y se retoma en la próxima pasada DIARIA. No se pide reintento
          // inmediato (`remaining`), porque repetir cada 5 minutos golpearía a Meta justo cuando está limitando.
          out.remaining = false;
          break;
        }
      } catch (e) {
        this.report("account", e);
        await this.d.db.setStatus(a.orgId, a.id, "ERROR", this.now()).catch((er) => this.report("status", er));
      }
    }
    return out;
  }

  /** Devuelve `true` si hay que parar toda la pasada (límite de la red). */
  private async one(a: MetricsAccount, out: CollectorResult): Promise<boolean> {
    const at = this.now();
    if (a.network !== "INSTAGRAM" && a.network !== "FACEBOOK") return false;
    const net: Network = a.network;
    // Cuenta conectada antes de este cambio (o sin el permiso): se dice claro y publicar no se toca.
    if (!hasInsightsScope(net, a.scopes)) {
      await this.d.db.setStatus(a.orgId, a.id, "NO_PERMISSION", at);
      return false;
    }
    const token = a.tokenEnc ? this.d.open(a.tokenEnc) : null;
    if (!token) {
      // Un fallo LOCAL al abrir el token (clave rotada, fila dañada) no es un acceso vencido en Meta: solo se anota, sin tocar el estado de publicar.
      await this.d.db.setStatus(a.orgId, a.id, "ERROR", at);
      return false;
    }

    const acc = await this.d.insights.readAccount(net, a.externalId, token);
    if (!acc.ok) return this.failed(a, acc, at);
    await this.d.db.saveDaily(a.orgId, a.id, utcDay(at), { followers: acc.followers, mediaCount: acc.mediaCount, reach: acc.reach });

    const list = await this.d.insights.listMedia(net, a.externalId, token, this.d.mediaLimit ?? DEFAULT_MEDIA_LIMIT);
    if (!list.ok) return this.failed(a, list, at);
    const stored = new Map((await this.d.db.storedPosts(a.orgId, a.id, list.items.map((i: MediaItem) => i.externalId))).map((s) => [s.externalId, s]));
    let done = 0;
    for (const item of list.items) {
      if (!isDue(item.publishedAt, stored.get(item.externalId)?.measuredAt ?? null, at)) {
        out.skipped++;
        continue;
      }
      if (done >= (this.d.maxPostsPerAccount ?? DEFAULT_MAX_POSTS)) {
        out.remaining = true;
        break;
      }
      const m = await this.d.insights.readMedia(net, item.externalId, token);
      if (!m.ok) return this.failed(a, m, at);
      await this.d.db.savePost(a.orgId, a, item, mergeNumbers(item, m), at);
      done++;
      out.measured++;
    }
    await this.d.db.setStatus(a.orgId, a.id, "OK", at);
    return false;
  }

  private async failed(a: MetricsAccount, f: Fail, at: Date): Promise<boolean> {
    if (f.kind === "RATE_LIMIT") return true;
    if (f.kind === "TOKEN") {
      await this.d.db.flagReconnect(a.orgId, a.id);
      await this.d.db.setStatus(a.orgId, a.id, "RECONNECT", at);
    } else {
      await this.d.db.setStatus(a.orgId, a.id, f.kind === "NO_PERMISSION" ? "NO_PERMISSION" : "ERROR", at);
    }
    return false;
  }
}

/** Me gusta y comentarios vienen de la lista; el resto, de `insights`. Lo que ninguna entregó queda `null`. */
function mergeNumbers(item: MediaItem, m: MediaNumbers): PostNumbers {
  return { views: m.views, reach: m.reach, likes: item.likes, comments: item.comments, saves: m.saves, shares: m.shares ?? item.shares, interactions: m.interactions };
}
