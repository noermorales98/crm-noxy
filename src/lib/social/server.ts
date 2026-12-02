import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { sendEmail } from "@/src/lib/email";
import { MediaService } from "./media-service";
import { prismaMediaDb } from "./media-db.prisma";
import { QuotaService } from "./quota-service";
import { prismaQuotaStore } from "./quota-store.prisma";
import { r2FromEnv } from "./storage/r2";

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
export async function requireOrg(): Promise<{ userId: string; orgId: string } | NextResponse> {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const orgId = (session as { currentOrganizationId?: string | null }).currentOrganizationId;
  if (!orgId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });
  return { userId: session.user.id, orgId };
}
