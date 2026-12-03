import type { Publisher } from "./publisher";

const STALE_PUBLISHING_MS = 5 * 60 * 1000;
/** Un post nuevo solo se empieza en los primeros 12 s: publicar uno puede tardar hasta ~45 s y la función termina a los 60 s. Lo que quede lo retoma el siguiente cron (5 min). */
const DEFAULT_BUDGET_MS = 12_000;

export interface SchedulerDb {
  /** Programadas cuya hora llegó, y posts que quedaron en PUBLISHING (proceso caído) desde antes de `staleBefore`. */
  dueScheduled(now: Date, staleBefore: Date, limit: number): Promise<{ orgId: string; postId: string; stuck: boolean }[]>;
  /** SCHEDULED y vencida → PUBLISHING, de forma atómica: solo una llamada la gana. */
  claimDue(orgId: string, postId: string, now: Date): Promise<boolean>;
}

export interface SchedulerDeps {
  db: SchedulerDb;
  publisher: Pick<Publisher, "publish">;
  now?: () => Date;
  /** Ventana en la que se empiezan posts nuevos; lo que quede se retoma en la siguiente llamada del cron. */
  budgetMs?: number;
  batchSize?: number;
  onError?: (where: string, e: unknown) => void;
}

export type RunResult = { due: number; published: number; failed: number; remaining: boolean };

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
    const seen = new Set<string>();
    const out: RunResult = { due: 0, published: 0, failed: 0, remaining: false };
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
