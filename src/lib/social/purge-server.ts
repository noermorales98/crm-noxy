import { prisma } from "@/src/lib/db";
import { ClientPurger, StoragePurgeError } from "./purge";
import { audit } from "./disconnect";
import { prismaDisconnectDb } from "./disconnect-db.prisma";
import { quotaService } from "./services";
import { r2FromEnv } from "./storage/r2";

export { StoragePurgeError };

const r2Configured = () => ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].every((k) => !!process.env[k]);

async function activeMedia(orgId: string, clientId: string): Promise<{ id: string; r2Key: string }[]> {
  const out: { id: string; r2Key: string }[] = [];
  let cursor: string | undefined;
  for (;;) {
    const batch = await prisma.socialMedia.findMany({ where: { organizationId: orgId, contentClientId: clientId, deletedAt: null }, select: { id: true, r2Key: true }, orderBy: { id: "asc" }, take: 500, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
    out.push(...batch);
    if (batch.length < 500) break;
    cursor = batch[batch.length - 1].id;
  }
  return out;
}

/**
 * Antes de borrar un cliente de contenido: elimina sus archivos del almacenamiento y libera el espacio.
 * Si el almacenamiento no está configurado y el cliente no tiene archivos, no hay nada que purgar y el borrado sigue normal.
 */
export async function purgeClientMedia(orgId: string, clientId: string): Promise<{ deletedMedia: number }> {
  if (!r2Configured()) {
    if ((await activeMedia(orgId, clientId)).length === 0) return { deletedMedia: 0 };
    throw new StoragePurgeError();
  }
  return new ClientPurger({
    db: { activeMedia },
    storage: r2FromEnv(),
    quota: quotaService(),
    audit: (o, event, data) => audit(prismaDisconnectDb, o, event, data),
  }).purgeClientMedia(orgId, clientId);
}
