// @ts-expect-error Node runner requires an explicit extension.
import { openToken, sealToken } from "./token-vault.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { signState, verifyState } from "./oauth-state.ts";

export type ConnectedAccountRow = { id: string; network: string; name: string; status: string; contentClientId: string };
export type NewAccount = { orgId: string; clientId: string; network: "FACEBOOK" | "INSTAGRAM"; externalId: string; name: string; metaUserId: string; accessTokenEnc: string; scopes: string };

export interface ConnectDb {
  findClient(orgId: string, clientId: string): Promise<{ id: string } | null>;
  /** "other_client": la cuenta ya existía bajo otro cliente; se renuevan sus credenciales pero no se mueve. */
  upsertAccount(a: NewAccount): Promise<"created" | "updated" | "other_client">;
  listAccounts(orgId: string, clientId: string): Promise<(ConnectedAccountRow & Record<string, unknown>)[]>;
  /** Cuentas de la organización que ya existen para esas páginas / cuentas de Instagram, con su cliente. */
  findExisting(orgId: string, keys: { network: string; externalId: string }[]): Promise<{ network: string; externalId: string; clientId: string; clientName: string }[]>;
}

/** Estado de una cuenta en el selector: libre, ya conectada a este cliente, o en otro cliente (no se mueve). */
export type PickState = "free" | "here" | "elsewhere";
export type PickPage = {
  pageId: string;
  name: string;
  facebook: PickState;
  instagram: { id: string; username: string; state: PickState; clientName?: string } | null;
  facebookClientName?: string;
};
export type PickSelection = { pageId: string; facebook: boolean; instagram: boolean };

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
/** Cuánto vive el acceso guardado entre el regreso de Meta y la elección de cuentas. */
export const PICK_TTL_MS = 15 * 60 * 1000;
export const META_SCOPES = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"];
/** Estadísticas: se piden, pero NO se exigen. Sin ellas la cuenta se conecta igual y publica; solo queda sin medición (ver `hasInsightsScope`). */
export const META_OPTIONAL_SCOPES = ["instagram_manage_insights", "read_insights", "pages_read_user_content"];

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
    const p = new URLSearchParams({ client_id: this.d.appId, config_id: this.d.loginConfigId, redirect_uri: this.d.redirectUri, state, scope: [...META_SCOPES, ...META_OPTIONAL_SCOPES].join(","), response_type: "code" });
    return { status: 200, body: { url: `https://www.facebook.com/${this.d.graphVersion ?? "v21.0"}/dialog/oauth?${p.toString()}`, nonce } };
  }

  /** Procesa el regreso de Meta. Nunca lanza: siempre devuelve a dónde redirigir. */
  async finish(i: { code?: string; error?: string; state?: string; cookieNonce: string; session: { orgId: string; userId: string } }): Promise<{ redirect: string; pick?: string }> {
    const payload = i.state ? verifyState(i.state, i.cookieNonce, this.now()) : null;
    if (!payload || payload.userId !== i.session.userId || payload.orgId !== i.session.orgId) return { redirect: back({ error: "state" }) };
    if (!(await this.d.db.findClient(payload.orgId, payload.clientId))) return { redirect: back({ error: "state" }) };
    if (i.error) return { redirect: back({ cliente: payload.clientId, error: i.error === "access_denied" ? "access_denied" : "meta" }) };
    if (!i.code) return { redirect: back({ cliente: payload.clientId, error: "meta" }) };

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
      if (META_SCOPES.some((s) => !granted.includes(s))) return { redirect: back({ cliente: payload.clientId, error: "permissions" }) };
      const rows = await this.fetchPages(userToken);
      if (rows.list.length === 0) return { redirect: back({ cliente: payload.clientId, error: "no_pages" }) };
      // Nada se conecta todavía: el acceso se guarda cifrado y la persona elige qué páginas y cuentas de Instagram son de este cliente.
      const pick = sealToken(JSON.stringify({ t: userToken, m: me.id, o: payload.orgId, u: payload.userId, c: payload.clientId, s: granted.join(","), e: this.now().getTime() + PICK_TTL_MS }));
      return { redirect: back({ cliente: payload.clientId, elegir: "1" }), pick };
    } catch (e) {
      (this.d.onError ?? ((w, err) => console.error(`[social/connect] ${w}:`, err instanceof Error ? err.name : "error")))("callback", e);
      return { redirect: back({ cliente: payload.clientId, error: "graph" }) };
    }
  }

  private async fetchPages(userToken: string): Promise<{ list: PageRow[]; truncated: boolean }> {
    const list: PageRow[] = [];
    let url: string | null = `${this.base()}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token,instagram_business_account{id,username}", limit: "50", access_token: userToken })}`;
    for (let n = 0; url && n < MAX_PAGES; n++) {
      const page = (await this.d.graph(url)) as { data?: PageRow[]; paging?: { next?: unknown } };
      if (Array.isArray(page.data)) list.push(...page.data);
      url = str(page.paging?.next) && page.paging.next.startsWith("https://graph.facebook.com/") ? page.paging.next : null;
    }
    return { list, truncated: url !== null };
  }

  /** Acceso guardado por `finish`: solo vale para la misma persona y organización, y vence a los 15 minutos. */
  private readPick(pick: string, session: { orgId: string; userId: string }): { t: string; m: string; o: string; u: string; c: string; s: string } | null {
    if (!pick) return null;
    try {
      const plain = openToken(pick);
      if (!plain) return null;
      const v = JSON.parse(plain) as Record<string, unknown>;
      if (![v.t, v.m, v.o, v.u, v.c, v.s].every((x) => typeof x === "string") || typeof v.e !== "number") return null;
      if (v.e < this.now().getTime() || v.o !== session.orgId || v.u !== session.userId) return null;
      return v as unknown as { t: string; m: string; o: string; u: string; c: string; s: string };
    } catch {
      return null;
    }
  }

  /** Páginas e Instagram que Meta dejó ver, con su estado. Nunca devuelve tokens. */
  async listPages(i: { pick: string; session: { orgId: string; userId: string } }): Promise<{ status: 200; body: { clientId: string; pages: PickPage[]; truncated: boolean } } | { status: 410 | 502; body: { error: string } }> {
    const pick = this.readPick(i.pick, i.session);
    if (!pick || !(await this.d.db.findClient(pick.o, pick.c))) return { status: 410, body: { error: "La conexión venció. Vuelve a conectar la cuenta." } };
    try {
      const { list, truncated } = await this.fetchPages(pick.t);
      const valid = list.filter((p) => str(p.id) && str(p.access_token));
      const keys = valid.flatMap((p) => [{ network: "FACEBOOK", externalId: p.id as string }, ...(p.instagram_business_account && str(p.instagram_business_account.id) ? [{ network: "INSTAGRAM", externalId: p.instagram_business_account.id }] : [])]);
      const existing = await this.d.db.findExisting(pick.o, keys);
      const stateOf = (network: string, id: string): { state: PickState; clientName?: string } => {
        const hit = existing.find((e) => e.network === network && e.externalId === id);
        if (!hit) return { state: "free" };
        return hit.clientId === pick.c ? { state: "here" } : { state: "elsewhere", clientName: hit.clientName };
      };
      const pages: PickPage[] = valid.map((p) => {
        const fb = stateOf("FACEBOOK", p.id as string);
        const ig = p.instagram_business_account;
        const igState = ig && str(ig.id) ? stateOf("INSTAGRAM", ig.id) : null;
        return {
          pageId: p.id as string,
          name: str(p.name) ? p.name : (p.id as string),
          facebook: fb.state,
          ...(fb.clientName ? { facebookClientName: fb.clientName } : {}),
          instagram: ig && str(ig.id) && igState ? { id: ig.id, username: str(ig.username) ? ig.username : ig.id, state: igState.state, ...(igState.clientName ? { clientName: igState.clientName } : {}) } : null,
        };
      });
      return { status: 200, body: { clientId: pick.c, pages, truncated } };
    } catch (e) {
      (this.d.onError ?? ((w, err) => console.error(`[social/connect] ${w}:`, err instanceof Error ? err.name : "error")))("listPages", e);
      return { status: 502, body: { error: "No se pudo leer tu lista de páginas en Meta." } };
    }
  }

  /** Conecta solo lo elegido bajo el cliente del flujo. Una cuenta de otro cliente no se mueve. */
  async savePages(i: { pick: string; session: { orgId: string; userId: string }; selections: PickSelection[] }): Promise<{ status: 200; body: { clientId: string; connected: number; elsewhere: number } } | { status: 400 | 410 | 502; body: { error: string } }> {
    const pick = this.readPick(i.pick, i.session);
    if (!pick || !(await this.d.db.findClient(pick.o, pick.c))) return { status: 410, body: { error: "La conexión venció. Vuelve a conectar la cuenta." } };
    try {
      const { list } = await this.fetchPages(pick.t);
      const accounts: NewAccount[] = [];
      for (const sel of i.selections) {
        const pg = list.find((p) => p.id === sel.pageId);
        if (!pg || !str(pg.id) || !str(pg.access_token)) continue;
        const enc = sealToken(pg.access_token);
        const base = { orgId: pick.o, clientId: pick.c, metaUserId: pick.m, accessTokenEnc: enc, scopes: pick.s };
        const name = str(pg.name) ? pg.name : pg.id;
        if (sel.facebook && !accounts.some((a) => a.network === "FACEBOOK" && a.externalId === pg.id)) accounts.push({ ...base, network: "FACEBOOK", externalId: pg.id, name });
        const ig = pg.instagram_business_account;
        if (sel.instagram && ig && str(ig.id) && !accounts.some((a) => a.network === "INSTAGRAM" && a.externalId === ig.id)) accounts.push({ ...base, network: "INSTAGRAM", externalId: ig.id, name: str(ig.username) ? `@${ig.username}` : name });
      }
      if (accounts.length === 0) return { status: 400, body: { error: "Elige al menos una cuenta." } };
      let elsewhere = 0;
      for (const a of accounts) if ((await this.d.db.upsertAccount(a)) === "other_client") elsewhere++;
      return { status: 200, body: { clientId: pick.c, connected: accounts.length - elsewhere, elsewhere } };
    } catch (e) {
      (this.d.onError ?? ((w, err) => console.error(`[social/connect] ${w}:`, err instanceof Error ? err.name : "error")))("savePages", e);
      return { status: 502, body: { error: "No se pudieron conectar las cuentas." } };
    }
  }

  async list(orgId: string, clientId: string): Promise<{ status: number; body: { accounts: ConnectedAccountRow[] } }> {
    const rows = await this.d.db.listAccounts(orgId, clientId);
    return { status: 200, body: { accounts: rows.map((r) => ({ id: r.id, network: r.network, name: r.name, status: r.status, contentClientId: r.contentClientId })) } };
  }
}
