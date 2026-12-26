import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { hasPermission } from "@/src/lib/permissions";
import type { ProjectAccess, ProjectInfo } from "@/src/lib/project-ui";

const fullName = (person: { firstName: string; lastName: string | null }) => `${person.firstName} ${person.lastName ?? ""}`.trim();

/** Proyecto de la marca en curso para la ficha. Sin sesión lleva a entrar; si no es de esta marca, no existe. */
export const requireProject = cache(async (id: string): Promise<{ project: ProjectInfo; can: ProjectAccess; organizationId: string }> => {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const organizationId = session.currentOrganizationId;
  if (!organizationId) notFound();

  const named = { select: { id: true, name: true } };
  const row = await prisma.project.findFirst({
    where: { id, organizationId },
    select: {
      id: true,
      name: true,
      description: true,
      icon: true,
      isPublic: true,
      clientCompany: named,
      client: named,
      emailAccountCompany: named,
      contact: { select: { id: true, firstName: true, lastName: true } },
      deal: { select: { id: true, title: true } },
    },
  });
  if (!row) notFound();

  const may = (module: "kb" | "mail" | "vault") => hasPermission(session.role, session.permissions, module);
  return {
    organizationId,
    can: { kb: may("kb"), mail: may("mail"), vault: may("vault") },
    project: {
      id: row.id,
      name: row.name,
      description: row.description,
      icon: row.icon,
      isPublic: row.isPublic,
      company: row.clientCompany,
      client: row.client,
      mailAccount: row.emailAccountCompany,
      contact: row.contact && { id: row.contact.id, name: fullName(row.contact) },
      deal: row.deal && { id: row.deal.id, name: row.deal.title },
    },
  };
});
