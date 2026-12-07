// Auditoría de cuentas de redes no atendidas (fase 0 multi-red): una entrada por cuenta, para que el equipo vea que existen
// aunque el sistema no las procese. Solo lee la base y escribe en la auditoría: ninguna llamada de red, no cambia la cuenta.
import type { AuditData, AuditEvent } from "./disconnect";

export type UnsupportedAccount = { id: string; orgId: string; network: string; name: string };
export interface NetworkAuditDb {
  /** Cuentas (de cualquier estado) cuya red no está encendida, por id ascendente a partir de `afterId`. */
  unsupportedAccounts(afterId: string | null, take: number): Promise<UnsupportedAccount[]>;
  /** De `ids`, los que ya tienen una entrada NETWORK_UNAVAILABLE en esa organización. */
  auditedAccountIds(orgId: string, ids: string[]): Promise<string[]>;
}
export type NetworkAuditDeps = {
  db: NetworkAuditDb;
  audit: (orgId: string, event: AuditEvent, data: AuditData) => Promise<void>;
  /** Máximo de entradas nuevas por pasada. */
  limit?: number;
  onError?: (where: string, e: unknown) => void;
};
const DEFAULT_LIMIT = 200;
/** Tope de páginas por pasada (10 000 cuentas con el tope por defecto): acota la lectura sin atascar el reloj. */
const MAX_PAGES = 50;

export class NetworkAudit {
  private readonly d: NetworkAuditDeps;
  constructor(deps: NetworkAuditDeps) {
    this.d = deps;
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/network-audit] ${w}:`, err instanceof Error ? err.name : "error")))(where, e);
  }

  async run(): Promise<{ audited: number; already: number; remaining: boolean }> {
    const limit = this.d.limit ?? DEFAULT_LIMIT;
    const out = { audited: 0, already: 0, remaining: false };
    let after: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const rows = await this.d.db.unsupportedAccounts(after, limit);
      if (rows.length === 0) return out;
      after = rows[rows.length - 1].id;
      const byOrg = new Map<string, UnsupportedAccount[]>();
      for (const r of rows) byOrg.set(r.orgId, [...(byOrg.get(r.orgId) ?? []), r]);
      for (const [orgId, accounts] of byOrg) {
        const done = new Set(await this.d.db.auditedAccountIds(orgId, accounts.map((x) => x.id)));
        for (const acc of accounts) {
          if (done.has(acc.id)) { out.already++; continue; }
          if (out.audited >= limit) { out.remaining = true; return out; }
          try {
            await this.d.audit(orgId, "NETWORK_UNAVAILABLE", { targetId: acc.id, detail: { accountId: acc.id, network: acc.network, name: acc.name } });
            out.audited++;
          } catch (e) {
            this.report("audit", e);
          }
        }
      }
      if (rows.length < limit) return out;
    }
    // Tope de lectura alcanzado: solo se pide otra pasada si esta avanzó (si no, repetir no cambiaría nada y el reloj se quedaría girando).
    out.remaining = out.audited > 0;
    return out;
  }
}
