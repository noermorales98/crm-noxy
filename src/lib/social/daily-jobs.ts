// Tareas que corren una vez al día colgadas del reloj de 5 minutos (T111): revisión del acceso y reconciliación.
// Una marca en base de datos (`SocialJobRun`) impide repetirlas antes de 24 h sin añadir otro trabajo externo.
// Se RECLAMA la marca antes de correr (dos llamadas a la vez no duplican) y se LIBERA si la tarea falla o queda a medias.

export const DAILY_GAP_MS = 24 * 3_600_000;

export interface JobGate {
  /** Toma la marca si pasaron `minGapMs` desde la última. Devuelve la anterior, o `null` si otro la tiene o aún no toca. */
  claim(name: string, now: Date, minGapMs: number): Promise<{ previous: Date | null } | null>;
  /** Devuelve la marca a su valor anterior (`null` = no existía). */
  release(name: string, previous: Date | null): Promise<void>;
}
export type DailyJob = { name: string; run: () => Promise<Record<string, unknown> & { remaining?: boolean }> };
export type DailyJobsDeps = { gate: JobGate; jobs: DailyJob[]; now?: () => Date; gapMs?: number; onError?: (where: string, e: unknown) => void };

/** Un error de configuración con solo nombres de variables (nunca valores). */
function configMissing(e: unknown): string[] | null {
  if (!(e instanceof Error) || e.name !== "SocialConfigError") return null;
  const m = (e as Error & { missing?: unknown }).missing;
  return Array.isArray(m) && m.every((x) => typeof x === "string" && /^[A-Z][A-Z0-9_]*$/.test(x)) ? (m as string[]) : null;
}

export class DailyJobs {
  private readonly d: DailyJobsDeps;
  constructor(deps: DailyJobsDeps) {
    this.d = deps;
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/daily] ${w}:`, err instanceof Error ? err.name : "error")))(where, e);
  }

  async runIfDue(): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const job of this.d.jobs) {
      const now = this.d.now?.() ?? new Date();
      const claim = await this.d.gate.claim(job.name, now, this.d.gapMs ?? DAILY_GAP_MS);
      if (!claim) {
        out[job.name] = "skipped";
        continue;
      }
      try {
        const r = await job.run();
        out[job.name] = r;
        if (r.remaining === true) await this.d.gate.release(job.name, claim.previous); // quedó trabajo: sigue en la próxima llamada
      } catch (e) {
        await this.d.gate.release(job.name, claim.previous).catch((err) => this.report("release", err));
        const missing = configMissing(e);
        if (missing) out[job.name] = { skipped: "config", missing };
        else {
          this.report(job.name, e);
          out[job.name] = { error: true }; // sin detalle: puede traer datos
        }
      }
    }
    return out;
  }
}
