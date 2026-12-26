import { prisma } from "@/src/lib/db";
import ProjectOverview from "@/src/components/ProjectOverview";
import { requireProject } from "@/src/lib/project-info";
import { getProjectSubmissions } from "@/src/lib/project-submissions";
import type { ProjectActivityRow } from "@/src/lib/project-ui";
import { KB_LIVE } from "@/src/lib/kb-live";

/** Filas que enseña el resumen de cada cosa; el resto está en su pestaña. */
const RECENT = 4;

export default async function ProjectOverviewPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const { project, can, organizationId } = await requireProject(id);

  const [forms, campaigns, docs, recent, activity] = await Promise.all([
    prisma.form.findMany({ where: { projectId: id, organizationId }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, isActive: true } }),
    can.mail ? prisma.emailCampaign.findMany({ where: { projectId: id, organizationId }, orderBy: { createdAt: "desc" }, select: { id: true, subject: true, status: true } }) : [],
    can.kb
      ? prisma.kbPageRelation.findMany({
          where: { entityType: "PROJECT", entityId: id, page: { ...KB_LIVE, organizationId } },
          orderBy: { createdAt: "desc" },
          select: { page: { select: { id: true, title: true, emoji: true, isFolder: true } } },
        })
      : [],
    getProjectSubmissions({ projectId: id, organizationId, includeLeads: true, take: RECENT }),
    prisma.projectActivity.findMany({
      where: { projectId: id, organizationId },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, type: true, description: true, createdAt: true, createdBy: { select: { name: true } } },
    }),
  ]);

  return (
    <ProjectOverview
      project={project}
      can={can}
      forms={forms}
      campaigns={campaigns}
      docs={docs.map((relation) => relation.page)}
      submissions={recent.submissions}
      activity={activity.map((row) => ({ ...row, type: row.type as ProjectActivityRow["type"], createdAt: row.createdAt.toISOString() }))}
    />
  );
}
