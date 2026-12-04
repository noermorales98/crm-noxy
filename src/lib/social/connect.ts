// @ts-expect-error Node runner requires an explicit extension.
import { sealToken } from "./token-vault.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { signState, verifyState } from "./oauth-state.ts";

export type ConnectedAccountRow = { id: string; network: string; name: string; status: string; contentClientId: string };
export type NewAccount = { orgId: string; clientId: string; network: "FACEBOOK" | "INSTAGRAM"; externalId: string; name: string; metaUserId: string; accessTokenEnc: string; scopes: string };

export interface ConnectDb {
  findClient(orgId: string, clientId: string): Promise<{ id: string } | null>;
  /** "other_client": la cuenta ya existía bajo otro cliente; se renuevan sus credenciales pero no se mueve. */
  upsertAccount(a: NewAccount): Promise<"created" | "updated" | "other_client">;
  listAccounts(orgId: string, clientId: string): Promise<(ConnectedAccountRow & Record<string, unknown>)[]>;
}

export interface ConnectDeps {
  db: ConnectDb;
  /** GET a la Graph API que devuelve el JSON; lanza si la respuesta no es 2xx. */
  graph: (url: string) => Promise<unknown>;
  appId: string;
  appSecret: string;
  /** ID de la configuración de Facebook Login for Business con token de usuario. */
  loginConfigId: string;
  redirectUri: string;
  graphVersion?: string;
  now?: () => Date;
  newNonce?: () => string;
  onError?: (where: string, e: unknown) => void;
}

const MAX_PAGES = 5;
export const META_SCOPES = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"];

type PageRow = { id?: unknown; name?: unknown; access_token?: unknown; instagram_business_account?: { id?: unknown; username?: unknown } | null };
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const back = (q: Record<string, string>) => `/contenido/social?${new URLSearchParams(q).toString()}`;

export class ConnectService {
  private readonly d: ConnectDeps;
  constructor(deps: ConnectDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }
  private base() {
    return `https://graph.facebook.com/${this.d.graphVersion ?? "v21.0"}`;
  }

  /** Arranca el flujo: URL de Meta con estado firmado atado al nonce que la ruta guarda en cookie. */
  async start(i: { orgId: string; userId: string; clientId: string }): Promise<{ status: 200; body: { url: string; nonce: string } } | { status: 404; body: { error: string } }> {
    if (!(await this.d.db.findClient(i.orgId, i.clientId))) return { status: 404, body: { error: "No encontrado" } };
    const nonce = (this.d.newNonce ?? (() => crypto.randomUUID()))();
    const state = signState({ orgId: i.orgId, userId: i.userId, clientId: i.clientId }, nonce, this.now());
    const p = new URLSearchParams({ client_id: this.d.appId, config_id: this.d.loginConfigId, redirect_uri: this.d.redirectUri, state, scope: META_SCOPES.join(","), response_type: "code" });
    return { status: 200, body: { url: `https://www.facebook.com/${this.d.graphVersion ?? "v21.0"}/dialog/oauth?${p.toString()}`, nonce } };
  }

  /** Procesa el regreso de Meta. Nunca lanza: siempre devuelve a dónde redirigir. */
  async finish(i: { code?: string; error?: string; state?: string; cookieNonce: string; session: { orgId: string; userId: string } }): Promise<{ redirect: string }> {
    const payload = i.state ? verifyState(i.state, i.cookieNonce, this.now()) : null;
    if (!payload || payload.userId !== i.session.userId || payload.orgId !== i.session.orgId) return { redirect: back({ error: "state" }) };
    if (!(await this.d.db.findClient(payload.orgId, payload.clientId))) return { redirect: back({ error: "state" }) };
    if (i.error) return { redirect: back({ error: i.error === "access_denied" ? "access_denied" : "meta" }) };
    if (!i.code) return { redirect: back({ error: "meta" }) };

    try {
      const b = this.base();
      const short = (await this.d.graph(`${b}/oauth/access_token?${new URLSearchParams({ client_id: this.d.appId, client_secret: this.d.appSecret, redirect_uri: this.d.redirectUri, code: i.code })}`)) as { access_token?: unknown };
      if (!str(short.access_token)) throw new Error("sin token de usuario");
      const long = (await this.d.graph(`${b}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: this.d.appId, client_secret: this.d.appSecret, fb_exchange_token: short.access_token })}`)) as { access_token?: unknown };
      const userToken = str(long.access_token) ? long.access_token : short.access_token;
      const me = (await this.d.graph(`${b}/me?${new URLSearchParams({ fields: "id", access_token: userToken })}`)) as { id?: unknown };
      if (!str(me.id)) throw new Error("sin id de usuario");
      const perms = (await this.d.graph(`${b}/me/permissions?${new URLSearchParams({ access_token: userToken })}`)) as { data?: { permission?: unknown; status?: unknown }[] };
      const granted = (Array.isArray(perms.data) ? perms.data : []).filter((p) => p.status === "granted" && str(p.permission)).map((p) => p.permission as string);
      if (META_SCOPES.some((s) => !granted.includes(s))) return { redirect: back({ error: "permissions" }) };
      const rows: PageRow[] = [];
      let url: string | null = `${b}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token,instagram_business_account{id,username}", limit: "50", access_token: userToken })}`;
      for (let n = 0; url && n < MAX_PAGES; n++) {
        const page = (await this.d.graph(url)) as { data?: PageRow[]; paging?: { next?: unknown } };
        if (Array.isArray(page.data)) rows.push(...page.data);
        url = str(page.paging?.next) && page.paging.next.startsWith("https://graph.facebook.com/") ? page.paging.next : null;
      }
      const truncated = url !== null;

      const accounts: NewAccount[] = [];
      let noInstagram = 0;
      for (const pg of rows) {
        if (!str(pg.id) || !str(pg.access_token)) continue;
        const enc = sealToken(pg.access_token);
        const name = str(pg.name) ? pg.name : pg.id;
        const base = { orgId: payload.orgId, clientId: payload.clientId, metaUserId: me.id, accessTokenEnc: enc, scopes: granted.join(",") };
        accounts.push({ ...base, network: "FACEBOOK", externalId: pg.id, name });
        const ig = pg.instagram_business_account;
        if (ig && str(ig.id)) accounts.push({ ...base, network: "INSTAGRAM", externalId: ig.id, name: str(ig.username) ? `@${ig.username}` : name });
        else noInstagram++;
      }
      if (accounts.length === 0) return { redirect: back({ error: "no_pages" }) };
      let elsewhere = 0;
      for (const a of accounts) if ((await this.d.db.upsertAccount(a)) === "other_client") elsewhere++;
      const q: Record<string, string> = { connected: String(accounts.length - elsewhere) };
      if (noInstagram > 0) q.noig = String(noInstagram);
      if (elsewhere > 0) q.elsewhere = String(elsewhere);
      if (truncated) q.truncated = "1";
      return { redirect: back(q) };
    } catch (e) {
      (this.d.onError ?? ((w, err) => console.error(`[social/connect] ${w}:`, err instanceof Error ? err.name : "error")))("callback", e);
      return { redirect: back({ error: "graph" }) };
    }
  }

  async list(orgId: string, clientId: string): Promise<{ status: number; body: { accounts: ConnectedAccountRow[] } }> {
    const rows = await this.d.db.listAccounts(orgId, clientId);
    return { status: 200, body: { accounts: rows.map((r) => ({ id: r.id, network: r.network, name: r.name, status: r.status, contentClientId: r.contentClientId })) } };
  }
}
