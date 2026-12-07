import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { MediaService } from "./media-service";
import { prismaMediaDb } from "./media-db.prisma";
import { r2FromEnv } from "./storage/r2";
import { lazyStorage } from "./storage/lazy";
import { ConnectService } from "./connect";
import { SocialConfigError, configMissing } from "./config-error";
import { DisconnectService, audit } from "./disconnect";
import { prismaDisconnectDb } from "./disconnect-db.prisma";
import { Publisher } from "./publisher";
import { prismaPublisherDb } from "./publisher-db.prisma";
import { MetaProvider, fetchGraphHttp } from "./providers/meta";
import { MetaInsights } from "./providers/meta-insights";
import { MetricsCollector } from "./metrics-collector";
import { prismaMetricsDb } from "./metrics-db.prisma";
import { MetricsRead } from "./metrics-read";
import { prismaMetricsReadDb } from "./metrics-read-db.prisma";
import { MetaCallbacks } from "./meta-callbacks";
import { Scheduler } from "./scheduler";
import { prismaSchedulerDb } from "./scheduler-db.prisma";
import { prismaMetaCallbacksDb } from "./meta-callbacks-db.prisma";
import { prismaConnectDb } from "./connect-db.prisma";
import { AccessCheck, parseDebugToken } from "./access-check";
import { prismaAccessDb } from "./access-db.prisma";
import { openToken } from "./token-vault";
import { Reconcile } from "./reconcile";
import { DailyJobs } from "./daily-jobs";
import { withNetworkGuard } from "./provider-guard";
import { NetworkAudit } from "./network-audit";
import { prismaNetworkAuditDb } from "./network-audit-db.prisma";
import { prismaJobGate, prismaReconcileDb } from "./reconcile-db.prisma";
import { sendEmail } from "@/src/lib/email";

export { quotaService } from "./services";
export { SocialConfigError } from "./config-error";

/** Respuesta de error de una ruta social: si falta configuración dice qué falta (solo nombres); si no, la genérica. */
export function socialError(e: unknown, fallback: string): NextResponse {
  if (e instanceof SocialConfigError) {
    return NextResponse.json({ error: "Falta configurar el servidor.", code: "config", missing: e.missing }, { status: 503 });
  }
  return jsonFromUnknownError(e, fallback);
}
import { quotaService } from "./services";

export function mediaService(): MediaService {
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL ?? "";
  if (!publicBaseUrl) throw new SocialConfigError(["R2_PUBLIC_BASE_URL"]);
  return new MediaService({ db: prismaMediaDb, storage: r2FromEnv(), quota: quotaService(), publicBaseUrl });
}

/** Sesión y organización activa; devuelve la respuesta 401/400 lista si falta algo. */
export async function requireOrg(): Promise<{ userId: string; orgId: string; role: string | null } | NextResponse> {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const orgId = (session as { currentOrganizationId?: string | null }).currentOrganizationId;
  if (!orgId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });
  return { userId: session.user.id, orgId, role: ((session as { role?: string | null }).role ?? null) };
}

const GRAPH_TIMEOUT_MS = 15000;

async function graphGet(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(GRAPH_TIMEOUT_MS), cache: "no-store" });
  if (!res.ok) throw new Error(`Graph ${res.status}`); // sin cuerpo: puede traer tokens
  return res.json();
}

export function publicBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.noxthy.co").replace(/\/$/, "");
}

/** `needsMeta: false` sirve para solo leer cuentas ya guardadas, que no necesita las claves de la app de Meta. */
export function connectService(opts: { needsMeta?: boolean } = {}): ConnectService {
  const appId = process.env.META_APP_ID ?? "";
  const appSecret = process.env.META_APP_SECRET ?? "";
  const loginConfigId = process.env.META_LOGIN_CONFIG_ID ?? "";
  if (opts.needsMeta !== false) {
    const missing = configMissing(process.env, ["META_APP_ID", "META_APP_SECRET", "META_LOGIN_CONFIG_ID"]);
    if (missing.length) throw new SocialConfigError(missing);
  }
  return new ConnectService({ db: prismaConnectDb, graph: graphGet, appId, appSecret, loginConfigId, redirectUri: `${publicBaseUrl()}/api/social/callback/meta` });
}

export function disconnectService(): DisconnectService {
  return new DisconnectService({
    db: prismaDisconnectDb,
    storage: r2FromEnv(),
    quota: quotaService(),
    audit: (orgId, event, data) => audit(prismaDisconnectDb, orgId, event, data),
  });
}

export function publisher(): Publisher {
  return new Publisher({
    db: prismaPublisherDb,
    provider: withNetworkGuard(new MetaProvider({ http: fetchGraphHttp })),
    // Perezoso: el cron corre cada 5 minutos aunque no haya nada que publicar, y entonces no debe exigir R2.
    storage: lazyStorage(r2FromEnv),
    quota: quotaService(),
    audit: (orgId, event, data) => audit(prismaDisconnectDb, orgId, event, data),
  });
}

/** Avisos de Meta; sin `META_APP_SECRET` ninguna firma valida (parseSignedRequest devuelve null). */
export function metaCallbacks(): MetaCallbacks {
  return new MetaCallbacks({
    db: prismaMetaCallbacksDb,
    cascade: (orgId, accountId) => disconnectService().deleteAccountCascade(orgId, accountId),
    audit: (orgId, event, data) => audit(prismaDisconnectDb, orgId, event, data),
    appSecret: process.env.META_APP_SECRET ?? "",
    baseUrl: publicBaseUrl(),
  });
}

/** Publica lo programado que ya toca (lo llama el cron externo). */
export function scheduler(): Scheduler {
  return new Scheduler({ db: prismaSchedulerDb, publisher: publisher() });
}

/** Revisión diaria del acceso de las cuentas. Usa el token de la APP (no el de la cuenta) para preguntar a Meta. */
export function accessCheck(): AccessCheck {
  const missing = configMissing(process.env, ["META_APP_ID", "META_APP_SECRET"]);
  if (missing.length) throw new SocialConfigError(missing);
  const appToken = `${process.env.META_APP_ID}|${process.env.META_APP_SECRET}`;
  return new AccessCheck({
    db: prismaAccessDb,
    debug: async (token) => {
      try {
        const q = new URLSearchParams({ input_token: token, access_token: appToken });
        return parseDebugToken(await graphGet(`https://graph.facebook.com/v21.0/debug_token?${q}`));
      } catch {
        return null; // sin respuesta no se acusa a nadie
      }
    },
    open: openToken,
    sendEmail,
    audit: (orgId, event, data) => audit(prismaDisconnectDb, orgId, event, data),
    contactEmail: process.env.CONTACT_EMAIL ?? "info@noxy.digital",
  });
}

/** Reconciliación diaria de R2 contra la base. */
export function reconcile(): Reconcile {
  return new Reconcile({
    db: prismaReconcileDb,
    storage: r2FromEnv(),
    release: (orgId, mediaId) => quotaService().release(orgId, mediaId),
    audit: (orgId, event, data) => audit(prismaDisconnectDb, orgId, event, data),
  });
}

/** Estadísticas de Instagram y Facebook. Solo lectura (GET); cada cuenta se abre con su propio token cifrado. */
export function metricsCollector(): MetricsCollector {
  return new MetricsCollector({
    db: prismaMetricsDb,
    insights: new MetaInsights({ get: (url) => fetchGraphHttp("GET", url) }),
    open: openToken,
  });
}

/** Registra una vez por cuenta las de redes no atendidas, para que el equipo las vea. Solo lee la base; no llama a ninguna red. */
export function networkAudit(): NetworkAudit {
  return new NetworkAudit({ db: prismaNetworkAuditDb, audit: (orgId, event, data) => audit(prismaDisconnectDb, orgId, event, data) });
}

/** Lectura de estadísticas guardadas para las pantallas. */
export function metricsRead(): MetricsRead {
  return new MetricsRead(prismaMetricsReadDb);
}

/** Tareas de una vez al día, colgadas del reloj de 5 minutos. Cada una crea sus dependencias solo si le toca correr. */
export function dailyJobs(): DailyJobs {
  return new DailyJobs({
    gate: prismaJobGate,
    jobs: [
      { name: "access-check", run: async () => ({ ...(await accessCheck().run()) }) },
      { name: "reconcile", run: async () => ({ ...(await reconcile().run()) }) },
      { name: "social-metrics", run: async () => ({ ...(await metricsCollector().run()) }) },
      { name: "network-audit", run: async () => ({ ...(await networkAudit().run()) }) },
    ],
  });
}
