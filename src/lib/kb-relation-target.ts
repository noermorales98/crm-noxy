import type { PrismaClient } from "@prisma/client";

/** La ficha con la que se relaciona un documento. `audience`: quién de fuera pasaría a verlo; `null` si nadie. */
export type RelationTarget = { audience: string | null };

/** `null` si la ficha no existe o es de otra organización: el título de un documento no puede acabar en la página de otra. */
export async function relationTarget(db: PrismaClient, organizationId: string, pageId: string, entityType: string, entityId: string): Promise<RelationTarget | null> {
  const where = { id: entityId, organizationId };
  if (entityType === "PROJECT") {
    const project = await db.project.findFirst({ where, select: { name: true, isPublic: true, publicToken: true } });
    if (!project) return null;
    if (!project.isPublic || !project.publicToken) return { audience: null };
    // Ya enlazado: no cambia quién lo ve.
    const linked = await db.kbPageRelation.count({ where: { pageId, entityType, entityId, page: { organizationId, deletedAt: null } } });
    return { audience: linked > 0 ? null : `Quien tenga el enlace del proyecto público «${project.name}»` };
  }
  const count = {
    FORM: () => db.form.count({ where }),
    CLIENT: () => db.client.count({ where }),
    COMPANY: () => db.company.count({ where }),
    APPOINTMENT_TYPE: () => db.appointmentType.count({ where }),
    CONTACT: () => db.contact.count({ where }),
    DEAL: () => db.deal.count({ where }),
  }[entityType];
  return count && (await count()) > 0 ? { audience: null } : null;
}
