import type { Publisher } from "./publisher";

const STALE_PUBLISHING_MS = 5 * 60 * 1000;
/** Un post nuevo solo se empieza en los primeros 12 s: publicar uno puede tardar hasta ~45 s y la función termina a los 60 s. Lo que quede lo retoma el siguiente cron (5 min). */
const DEFAULT_BUDGET_MS = 12_000;

export interface SchedulerDb {
  /** Programadas cuya hora llegó, y posts que quedaron en PUBLISHING (proceso caído) desde antes de `staleBefore`. */
  dueScheduled(now: Date, staleBefore: Date, limit: number): Promise<{ orgId: string; postId: string; stuck: boolean }[]>;
  /** SCHEDULED y vencida → PUBLISHING, de forma atómica: solo una llamada la gana. */
  claimDue(orgId: string, postId: string, now: Date): Promise<boolean>;
  /**
   * Fase 2. Destinos con trabajo vencido: PROCESS (la red procesa un video y toca consultar), RETRY (fallo pasajero cuya espera se cumplió)
   * y REAP (quedaron «tomados» por un proceso que murió desde antes de `staleBefore`). Sin esta función no hay trabajo de este tipo.
   */
  dueTargets?(now: Date, staleBefore: Date, limit: number): Promise<DueTarget[]>;
}
export type DueTarget = { orgId: string; postId: string; targetId: string; kind: "PROCESS" | "RETRY" | "REAP" };

export interface SchedulerDeps {
  db: SchedulerDb;
  publisher: Pick<Publisher, "publish"> & Partial<Pick<Publisher, "continueTarget" | "runDueTarget" | "reapStale">>;
  now?: () => Date;
  /** Ventana en la que se empiezan posts nuevos; lo que quede se retoma en la siguiente llamada del cron. */
  budgetMs?: number;
  batchSize?: number;
  onError?: (where: string, e: unknown) => void;
}

export type RunResult = { due: number; published: number; failed: number; remaining: boolean; processing: number; retried: number };

/** Publica lo programado cuya hora ya llegó. Lo llama el cron externo; es seguro repetirlo y solaparlo. */
export class Scheduler {
  private readonly d: SchedulerDeps;
  constructor(deps: SchedulerDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }

  async runDue(): Promise<RunResult> {
    const started = this.now().getTime();
    const budget = this.d.budgetMs ?? DEFAULT_BUDGET_MS;
    const limit = this.d.batchSize ?? 10;
    const out: RunResult = { due: 0, published: 0, failed: 0, remaining: false, processing: 0, retried: 0 };
    // Primero lo que ya está en la red (consultas rápidas, y de ahí depende borrar el video), después lo programado.
    if (await this.runTargets(started, budget, limit, out)) return out;
    return this.runScheduled(started, budget, limit, out);
  }

  /** Destinos con trabajo vencido. Devuelve `true` si se acabó el tiempo y quedó trabajo (ya marcado en `out.remaining`). */
  private async runTargets(started: number, budget: number, limit: number, out: RunResult): Promise<boolean> {
    if (!this.d.db.dueTargets) return false;
    const now = this.now();
    const batch = await this.d.db.dueTargets(now, new Date(now.getTime() - STALE_PUBLISHING_MS), limit);
    const reaped = new Set<string>();
    for (const t of batch) {
      if (this.now().getTime() - started >= budget) {
        out.remaining = true;
        return true;
      }
      try {
        if (t.kind === "REAP") {
          if (!reaped.has(t.orgId)) {
            reaped.add(t.orgId);
            await this.d.publisher.reapStale?.(t.orgId);
          }
          continue;
        }
        const r = t.kind === "PROCESS" ? await this.d.publisher.continueTarget?.(t.orgId, t.postId, t.targetId) : await this.d.publisher.runDueTarget?.(t.orgId, t.postId, t.targetId);
        if (!r || r.status !== 200 || r.body.waiting === true) continue; // otra llamada lo tomó o aún no toca
        if (t.kind === "PROCESS") out.processing++;
        else out.retried++;
        if (r.body.status === "PUBLISHED") out.published++;
        else if (r.body.status === "FAILED") out.failed++;
      } catch (e) {
        out.failed++;
        (this.d.onError ?? ((w, err) => console.error(`[social/scheduler] ${w}:`, err instanceof Error ? err.name : "error")))("continue", e);
      }
    }
    return false;
  }

  private async runScheduled(started: number, budget: number, limit: number, out: RunResult): Promise<RunResult> {
    const seen = new Set<string>();
    for (let round = 0; round < 50; round++) {
      const now = this.now();
      const batch = (await this.d.db.dueScheduled(now, new Date(now.getTime() - STALE_PUBLISHING_MS), limit)).filter((p) => !seen.has(p.postId));
      if (batch.length === 0) return out;
      for (const p of batch) {
        if (this.now().getTime() - started >= budget) {
          out.remaining = true;
          return out;
        }
        seen.add(p.postId);
        out.due++;
        try {
          // Un post atascado ya no está SCHEDULED: se reanuda directamente (cada destino se reclama de forma atómica).
          if (!p.stuck && !(await this.d.db.claimDue(p.orgId, p.postId, this.now()))) {
            out.due--; // otra ejecución o la cancelación lo tomó antes
            continue;
          }
          const r = await this.d.publisher.publish(p.orgId, p.postId);
          if (r.status === 200 && r.body.status === "PUBLISHED") out.published++;
          else out.failed++;
        } catch (e) {
          out.failed++;
          (this.d.onError ?? ((w, err) => console.error(`[social/scheduler] ${w}:`, err instanceof Error ? err.name : "error")))("publish", e);
        }
      }
    }
    out.remaining = true;
    return out;
  }
}
