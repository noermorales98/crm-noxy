import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { sendEmail } from "@/src/lib/email";
import { MediaService } from "./media-service";
import { prismaMediaDb } from "./media-db.prisma";
import { QuotaService } from "./quota-service";
import { prismaQuotaStore } from "./quota-store.prisma";
import { r2FromEnv } from "./storage/r2";
import { ConnectService } from "./connect";
import { DisconnectService, audit } from "./disconnect";
import { prismaDisconnectDb } from "./disconnect-db.prisma";
import { Publisher } from "./publisher";
import { prismaPublisherDb } from "./publisher-db.prisma";
import { MetaProvider, fetchGraphHttp } from "./providers/meta";
import { MetaCallbacks } from "./meta-callbacks";
import { prismaMetaCallbacksDb } from "./meta-callbacks-db.prisma";
import { prismaConnectDb } from "./connect-db.prisma";

const DEFAULT_MAX_BYTES = 8589934592; // 8 GB

export function quotaService(): QuotaService {
  return new QuotaService({
    store: prismaQuotaStore,
    sendEmail,
    maxBytes: Number(process.env.R2_MAX_BYTES) > 0 ? Number(process.env.R2_MAX_BYTES) : DEFAULT_MAX_BYTES,
    contactEmail: process.env.CONTACT_EMAIL ?? "info@noxy.digital",
  });
}

export function mediaService(): MediaService {
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL ?? "";
  if (!publicBaseUrl) throw new Error("Falta configurar R2_PUBLIC_BASE_URL.");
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

export function connectService(): ConnectService {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) throw new Error("Falta configurar META_APP_ID y META_APP_SECRET.");
  return new ConnectService({ db: prismaConnectDb, graph: graphGet, appId, appSecret, redirectUri: `${publicBaseUrl()}/api/social/callback/meta` });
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
    provider: new MetaProvider({ http: fetchGraphHttp }),
    storage: r2FromEnv(),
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
