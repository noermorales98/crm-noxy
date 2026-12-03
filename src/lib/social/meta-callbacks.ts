// @ts-expect-error Node runner requires an explicit extension.
import { parseSignedRequest } from "./meta-signed-request.ts";
import type { AuditData, AuditEvent } from "./disconnect";

export interface MetaCallbacksDb {
  accountsOfMetaUser(metaUserId: string): Promise<{ id: string; orgId: string }[]>;
  createRequest(r: { code: string; metaUserId: string; at: Date }): Promise<void>;
  completeRequest(code: string, at: Date): Promise<void>;
  findRequest(code: string): Promise<{ status: string; createdAt: Date; completedAt: Date | null } | null>;
  /** Marca DISCONNECTED y vacía el token de todas las cuentas de esa persona. */
  disconnectAccounts(metaUserId: string): Promise<{ id: string; orgId: string }[]>;
}

export interface MetaCallbacksDeps {
  db: MetaCallbacksDb;
  /** `deleteAccountCascade` de T014. */
  cascade: (orgId: string, accountId: string) => Promise<{ deletedMedia: number }>;
  audit: (orgId: string, event: AuditEvent, data: AuditData) => Promise<void>;
  appSecret: string;
  baseUrl: string;
  now?: () => Date;
  newCode?: () => string;
  onError?: (where: string, e: unknown) => void;
}

type Result = { status: number; body: Record<string, unknown> };
const CODE_FORMAT = /^[A-Za-z0-9_-]{6,64}$/;
const day = (d: Date) => d.toISOString().slice(0, 10);
const bad = (): Result => ({ status: 400, body: { error: "Solicitud inválida" } });

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return Buffer.from(bytes).toString("base64url");
}

/** Avisos públicos de Meta (autenticados solo por la firma del `signed_request`) y consulta del estado de una eliminación. */
export class MetaCallbacks {
  private readonly d: MetaCallbacksDeps;
  constructor(deps: MetaCallbacksDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/meta-callbacks] ${w}:`, err instanceof Error ? err.name : "error")))(where, e);
  }
  private async tryAudit(orgId: string, event: AuditEvent, detail: Record<string, unknown>) {
    try {
      await this.d.audit(orgId, event, { detail });
    } catch (e) {
      this.report("audit", e);
    }
  }

  async dataDeletion(signedRequest: string): Promise<Result> {
    const parsed = parseSignedRequest(signedRequest, this.d.appSecret);
    if (!parsed) return bad();
    const code = (this.d.newCode ?? randomCode)();
    await this.d.db.createRequest({ code, metaUserId: parsed.user_id, at: this.now() });
    const accounts = await this.d.db.accountsOfMetaUser(parsed.user_id);
    const perOrg = new Map<string, { accounts: number; deletedMedia: number }>();
    let failed = 0;
    for (const a of accounts) {
      try {
        const { deletedMedia } = await this.d.cascade(a.orgId, a.id);
        const o = perOrg.get(a.orgId) ?? { accounts: 0, deletedMedia: 0 };
        o.accounts++;
        o.deletedMedia += deletedMedia;
        perOrg.set(a.orgId, o);
      } catch (e) {
        failed++;
        this.report("cascade", e);
      }
    }
    for (const [orgId, o] of perOrg) await this.tryAudit(orgId, "META_DATA_DELETION", { solicitud: code, accounts: o.accounts, deletedMedia: o.deletedMedia });
    if (failed === 0) await this.d.db.completeRequest(code, this.now());
    // Meta exige respuesta aunque algo falle: la solicitud queda PENDING y se ve así en la página de estado.
    return { status: 200, body: { url: `${this.d.baseUrl.replace(/\/$/, "")}/eliminacion-de-datos?code=${code}`, confirmation_code: code } };
  }

  async deauthorize(signedRequest: string): Promise<Result> {
    const parsed = parseSignedRequest(signedRequest, this.d.appSecret);
    if (!parsed) return bad();
    const hit = await this.d.db.disconnectAccounts(parsed.user_id);
    const perOrg = new Map<string, number>();
    for (const a of hit) perOrg.set(a.orgId, (perOrg.get(a.orgId) ?? 0) + 1);
    for (const [orgId, n] of perOrg) await this.tryAudit(orgId, "META_DEAUTHORIZE", { accounts: n });
    return { status: 200, body: {} };
  }

  /** Estado público de una solicitud por su código: sin datos personales; código raro o inexistente → neutro. */
  async status(code: string): Promise<{ found: false } | { found: true; status: string; requestedAt: string; completedAt: string | null }> {
    if (!CODE_FORMAT.test(code)) return { found: false };
    const r = await this.d.db.findRequest(code);
    if (!r) return { found: false };
    return { found: true, status: r.status, requestedAt: day(r.createdAt), completedAt: r.completedAt ? day(r.completedAt) : null };
  }
}
