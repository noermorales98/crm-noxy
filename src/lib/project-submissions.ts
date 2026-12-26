import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { isListedAsContact, mergeSubmissions, type ProjectSubmission } from "@/src/lib/project-submission-types";

export type { ProjectSubmission } from "@/src/lib/project-submission-types";
export { isPlaceholderExtraFields } from "@/src/lib/project-submission-types";

export async function getProjectForms(projectId: string) {
  return prisma.form.findMany({
    where: { projectId },
    select: { id: true, name: true },
    orderBy: { createdAt: "desc" },
  });
}

/** Tareas de envíos nuevos. Las de quien ya sale como contacto se quitan después, con `isListedAsContact`. */
const leadTasks = (formIds: string[], organizationId: string): Prisma.TaskWhereInput => ({
  formId: { in: formIds },
  organizationId,
  contactId: null,
  deal: { is: { organizationId } },
});

const leadSelect = {
  id: true,
  createdAt: true,
  description: true,
  form: { select: { id: true, name: true } },
  deal: { select: { id: true, title: true, notes: true, contactId: true, contact: { select: { sourceFormId: true, createdAt: true } } } },
} satisfies Prisma.TaskSelect;

/**
 * Personas registradas en los formularios del proyecto. `includeLeads` suma los envíos nuevos y los enlaces a cada ficha:
 * solo para la pantalla privada. Sin él (enlace público) salen exactamente los contactos de siempre.
 */
export async function getProjectSubmissions(opts: {
  projectId: string;
  organizationId: string;
  formId?: string | null;
  includeLeads?: boolean;
  take?: number;
}): Promise<{ forms: { id: string; name: string }[]; submissions: ProjectSubmission[] }> {
  const forms = await getProjectForms(opts.projectId);
  const formIds = forms.map((f) => f.id);
  const filterIds =
    opts.formId && formIds.includes(opts.formId) ? [opts.formId] : formIds;

  if (filterIds.length === 0) {
    return { forms, submissions: [] };
  }

  const [contacts, leads] = await Promise.all([
    prisma.contact.findMany({
      where: {
        sourceFormId: { in: filterIds },
        organizationId: opts.organizationId,
      },
      orderBy: { createdAt: "desc" },
      take: opts.take,
      include: {
        sourceVariant: { select: { id: true, name: true } },
        sourceForm: { select: { id: true, name: true } },
        tasks: {
          take: 1,
          orderBy: { createdAt: "desc" },
          where: { formId: { in: filterIds } },
        },
      },
    }),
    opts.includeLeads
      ? prisma.task.findMany({
          where: leadTasks(filterIds, opts.organizationId),
          distinct: ["dealId"],
          orderBy: { createdAt: "desc" },
          // Margen: alguno puede salir ya como contacto.
          take: opts.take && opts.take + 20,
          select: leadSelect,
        })
      : [],
  ]);

  const fromContacts: ProjectSubmission[] = contacts.map((c) => ({
    id: c.id,
    firstName: c.firstName,
    lastName: c.lastName,
    email: c.email,
    phone: c.phone,
    createdAt: c.createdAt.toISOString(),
    sourceForm: c.sourceForm,
    sourceVariant: c.sourceVariant,
    extraFields: c.tasks?.[0]?.description ?? null,
    href: `/contacts/${c.id}`,
  }));
  return { forms, submissions: mergeSubmissions(fromContacts, leads, { formIds: filterIds, includeLeads: opts.includeLeads, take: opts.take }) };
}

/** Cuántos registros enseña la pantalla privada, envíos nuevos incluidos. */
export async function countProjectSubmissions(projectId: string, organizationId: string) {
  const forms = await getProjectForms(projectId);
  const formIds = forms.map((f) => f.id);
  if (formIds.length === 0) return 0;
  const [contacts, leads] = await Promise.all([
    prisma.contact.count({ where: { sourceFormId: { in: formIds }, organizationId } }),
    prisma.task.findMany({ where: leadTasks(formIds, organizationId), distinct: ["dealId"], orderBy: { createdAt: "desc" }, select: leadSelect }),
  ]);
  return contacts + leads.filter((task) => !isListedAsContact(task, formIds)).length;
}
