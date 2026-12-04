import type { AuditData, AuditEvent } from "./disconnect";

// Revisión diaria del acceso de cada cuenta (T110). Meta no ofrece renovar el acceso sin que la persona vuelva
// a entrar, así que el contrato es DETECTAR y pedir reconectar. Se usa `debug_token` con el token de la APP, de
// modo que revisar no gasta ni toca el acceso de la cuenta.

const DAY_MS = 86_400_000;
export const WARN_BEFORE_MS = 7 * DAY_MS;
/** Una cuenta revisada hace menos de esto no se vuelve a revisar (el reloj corre cada 5 min; la marca diaria la pone el cron). */
export const RECHECK_AFTER_MS = 20 * 3_600_000;
const DEFAULT_BATCH = 50;

export type DebugInfo = { valid: boolean; expiresAt: Date | null; dataAccessExpiresAt: Date | null };

/** Respuesta de `debug_token` → datos útiles, o `null` si no se puede leer (no se adivina). Fecha 0 = nunca vence. */
export function parseDebugToken(json: unknown): DebugInfo | null {
  const data = (json as { data?: unknown } | null)?.data;
  if (typeof data !== "object" || data === null) return null;
  const d = data as { is_valid?: unknown; expires_at?: unknown; data_access_expires_at?: unknown };
  if (typeof d.is_valid !== "boolean") return null;
  const date = (v: unknown): Date | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? new Date(v * 1000) : null);
  return { valid: d.is_valid, expiresAt: date(d.expires_at), dataAccessExpiresAt: date(d.data_access_expires_at) };
}

export type AccessAccount = { id: string; orgId: string; name: string; network: string; tokenEnc: string | null };
export interface AccessDb {
  /** Cuentas conectadas sin revisar desde `cutoff`, las más atrasadas primero. */
  accountsToCheck(cutoff: Date, limit: number): Promise<AccessAccount[]>;
  markChecked(orgId: string, accountId: string, i: { checkedAt: Date; expiresAt: Date | null }): Promise<void>;
  /** CONNECTED → RECONNECT_NEEDED. `true` solo para quien lo cambia: de ahí sale un único aviso. */
  flagReconnect(orgId: string, accountId: string, at: Date): Promise<boolean>;
  /** Marca el aviso previo. `true` solo la primera vez (hasta que la cuenta se reconecte). */
  markWarned(orgId: string, accountId: string, at: Date): Promise<boolean>;
  notify(orgId: string, n: { accountId: string; title: string; body: string }): Promise<void>;
}
export type AccessCheckDeps = {
  db: AccessDb;
  /** `null` = Meta no respondió o respondió algo ilegible. */
  debug: (token: string) => Promise<DebugInfo | null>;
  open: (box: string) => string | null;
  sendEmail: (m: { to: string; subject: string; html: string }) => Promise<unknown>;
  audit: (orgId: string, event: AuditEvent, data: AuditData) => Promise<void>;
  contactEmail: string;
  now?: () => Date;
  batchSize?: number;
  onError?: (where: string, e: unknown) => void;
};
export type AccessCheckResult = { checked: number; flagged: number; warned: number; unknown: number; remaining: boolean };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export class AccessCheck {
  private readonly d: AccessCheckDeps;
  constructor(deps: AccessCheckDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/access] ${w}:`, err instanceof Error ? err.name : "error")))(where, e);
  }

  async run(): Promise<AccessCheckResult> {
    const out: AccessCheckResult = { checked: 0, flagged: 0, warned: 0, unknown: 0, remaining: false };
    const batch = this.d.batchSize ?? DEFAULT_BATCH;
    const now = this.now();
    const rows = await this.d.db.accountsToCheck(new Date(now.getTime() - RECHECK_AFTER_MS), batch + 1);
    out.remaining = rows.length > batch;
    for (const a of rows.slice(0, batch)) {
      out.checked++;
      try {
        await this.one(a, now, out);
      } catch (e) {
        this.report("check", e); // una cuenta con problemas no frena a las demás; queda sin revisión anotada
      }
    }
    return out;
  }

  private async one(a: AccessAccount, now: Date, out: AccessCheckResult): Promise<void> {
    const token = a.tokenEnc === null ? null : this.d.open(a.tokenEnc);
    if (token === null) return this.flag(a, now, out, "no se pudo leer el acceso guardado");
    const info = await this.d.debug(token);
    if (info === null) {
      out.unknown++; // sin respuesta no se acusa a nadie: se reintenta en la siguiente revisión
      return;
    }
    const dataGone = info.dataAccessExpiresAt !== null && info.dataAccessExpiresAt.getTime() <= now.getTime();
    if (!info.valid || dataGone) return this.flag(a, now, out, info.valid ? "venció el acceso a los datos" : "el acceso venció o fue revocado");
    await this.d.db.markChecked(a.orgId, a.id, { checkedAt: now, expiresAt: info.expiresAt ?? info.dataAccessExpiresAt });
    const dates = [info.expiresAt, info.dataAccessExpiresAt].filter((x): x is Date => x !== null).map((x) => x.getTime());
    if (dates.length > 0 && Math.min(...dates) - now.getTime() <= WARN_BEFORE_MS) {
      if (!(await this.d.db.markWarned(a.orgId, a.id, now))) return;
      out.warned++;
      const days = Math.max(1, Math.ceil((Math.min(...dates) - now.getTime()) / DAY_MS));
      await this.tell(a, "El acceso de una cuenta vence pronto", `El acceso de la cuenta ${a.name} vence en ${days} día${days === 1 ? "" : "s"}. Reconéctala en Social Hub antes de que falle una publicación.`);
    }
  }

  private async flag(a: AccessAccount, now: Date, out: AccessCheckResult, motivo: string): Promise<void> {
    if (!(await this.d.db.flagReconnect(a.orgId, a.id, now))) return; // otra pasada ya lo marcó y avisó
    out.flagged++;
    await this.d.audit(a.orgId, "ACCESS_EXPIRED", { targetId: a.id, detail: { accountId: a.id, network: a.network, motivo } }).catch((e) => this.report("audit", e));
    await this.tell(a, "Reconecta una cuenta", `La cuenta ${a.name} perdió el acceso (${motivo}). Reconéctala en Social Hub para seguir publicando.`);
  }

  /** Aviso en la app y por correo. Ninguno rompe la revisión: se registra y se sigue. */
  private async tell(a: AccessAccount, title: string, body: string): Promise<void> {
    await this.d.db.notify(a.orgId, { accountId: a.id, title, body }).catch((e) => this.report("notify", e));
    const base = (process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.noxthy.co").replace(/\/$/, "");
    await this.d
      .sendEmail({ to: this.d.contactEmail, subject: title, html: `<p>${esc(body)}</p><p><a href="${base}/contenido/social">Abrir Social Hub</a></p>` })
      .catch((e) => this.report("email", e));
  }
}
