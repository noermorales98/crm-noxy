// Lectura de estadísticas para la pantalla «Publicaciones y viralidad». Atada a organización y marca; con tope.
// @ts-expect-error Node runner requires an explicit extension.
import { rank, type RankRow, type SortKey } from "./metrics-ranking.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { buildReport, inPeriod, periodOf, type DailyPoint, type Period, type Report } from "./metrics-report.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { engagement, STATUS_TEXT, type MetricsStatus } from "./metrics-rules.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { isEnabled } from "./networks.ts";

export type MetricRow = Omit<RankRow, "contentItemId" | "accountName"> & { accountId: string };
export interface MetricsReadDb {
  posts(orgId: string, clientId: string, limit: number): Promise<MetricRow[]>;
  /** Fotos diarias de las cuentas de la marca entre dos días (UTC, ambos incluidos). */
  dailies(orgId: string, clientId: string, from: Date, to: Date): Promise<DailyPoint[]>;
  accounts(orgId: string, clientId: string): Promise<{ id: string; network: string; name: string; insightsStatus: string | null; insightsCheckedAt: Date | null }[]>;
  /** Publicaciones hechas desde el CRM: id remoto → pieza del calendario. */
  pieceLinks(orgId: string, clientId: string, externalIds: string[]): Promise<{ externalPostId: string; contentItemId: string | null }[]>;
}
const POOL = 500;
/** Facebook devuelve «páginaId_publicaciónId»; el CRM guarda uno de los dos formatos: se compara por el último tramo. */
const tail = (id: string) => id.split("_").pop() ?? id;

export type AccountState = { id: string; network: string; name: string; status: MetricsStatus | "PENDING"; text: string; checkedAt: string | null };

export class MetricsRead {
  private readonly db: MetricsReadDb;
  constructor(db: MetricsReadDb) {
    this.db = db;
  }

  /** Reporte de los últimos `days` días (o de un periodo a medida) de una marca. Solo lee lo guardado. */
  async report(orgId: string, clientId: string, days: number | Period, now: Date = new Date()): Promise<{ status: number; body: Report }> {
    const period = typeof days === "number" ? periodOf(days, now) : days;
    const [dailies, posts] = await Promise.all([this.db.dailies(orgId, clientId, period.from, period.to), this.db.posts(orgId, clientId, POOL)]);
    return { status: 200, body: buildReport({ period, dailies, posts }) };
  }

  /** Ranking de publicaciones; con `period`, solo las publicadas dentro de él. */
  async ranking(orgId: string, clientId: string, sort: SortKey, limit = 50, period?: Period | null): Promise<{ status: number; body: { rows: (Omit<RankRow, "publishedAt"> & { publishedAt: string; engagementPct: number | null; fromCrm: boolean })[]; accounts: AccountState[] } }> {
    const [accounts, all] = await Promise.all([this.db.accounts(orgId, clientId), this.db.posts(orgId, clientId, POOL)]);
    const posts = period ? all.filter((p) => inPeriod(period, p.publishedAt)) : all;
    const names = new Map(accounts.map((a) => [a.id, a.name]));
    const links = await this.db.pieceLinks(orgId, clientId, posts.map((p) => p.externalId));
    const byTail = new Map(links.map((l) => [tail(l.externalPostId), l.contentItemId]));
    const rows: RankRow[] = posts.map((p) => ({ ...p, accountName: names.get(p.accountId) ?? "", contentItemId: byTail.get(tail(p.externalId)) ?? null }));
    const fromCrm = (r: RankRow) => byTail.has(tail(r.externalId));
    return {
      status: 200,
      body: {
        rows: rank(rows, sort, limit).map((r) => ({ ...r, publishedAt: r.publishedAt.toISOString(), engagementPct: engagement(r), fromCrm: fromCrm(r) })),
        accounts: accounts.map((a) => {
          if (!isEnabled(a.network)) return { id: a.id, network: a.network, name: a.name, status: "PENDING" as const, text: "Red no disponible", checkedAt: null };
          const s = (a.insightsStatus ?? "PENDING") as MetricsStatus | "PENDING";
          return { id: a.id, network: a.network, name: a.name, status: s, text: s === "PENDING" ? "Aún sin medir: se mide en la próxima pasada diaria" : (STATUS_TEXT[s as MetricsStatus] ?? STATUS_TEXT.ERROR), checkedAt: a.insightsCheckedAt?.toISOString() ?? null };
        }),
      },
    };
  }
}
