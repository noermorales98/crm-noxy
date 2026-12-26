import { prisma, isDbUnavailableError } from "@/src/lib/db";
import { AiPageContext } from "@/src/components/ai/AskAiButton";
import ProjectWorkspaceHeader from "@/src/components/ProjectWorkspaceHeader";
import { ProjectHeaderSetter } from "@/src/components/ProjectHeaderSetter";
import DbUnavailableNotice from "@/src/components/DbUnavailableNotice";
import { requireProject } from "@/src/lib/project-info";
import { countProjectSubmissions } from "@/src/lib/project-submissions";
import { KB_LIVE } from "@/src/lib/kb-live";

async function loadProject(id: string) {
  const { project, can, organizationId } = await requireProject(id);
  const [tasks, docs, submissions] = await Promise.all([
    prisma.task.count({ where: { projectId: id, organizationId, isCompleted: false } }),
    can.kb ? prisma.kbPageRelation.count({ where: { entityType: "PROJECT", entityId: id, page: { ...KB_LIVE, organizationId } } }) : 0,
    countProjectSubmissions(id, organizationId),
  ]);
  return { project, can, counts: { tasks, docs, submissions } };
}

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let loaded;
  try {
    loaded = await loadProject(id);
  } catch (error) {
    if (!isDbUnavailableError(error)) throw error;
    return (
      <div className="crm-mobile-bottom-clearance flex min-h-0 flex-1 flex-col bg-surface-app">
        <DbUnavailableNotice />
        <div className="flex flex-1 items-center justify-center px-6 py-12 text-center">
          <p className="max-w-sm text-sm text-text-secondary">
            No se pudo cargar el proyecto. El resto del CRM sigue disponible; reintenta cuando bajen las conexiones.
          </p>
        </div>
      </div>
    );
  }

  const { project, can, counts } = loaded;
  return (
    <>
      <AiPageContext context={{ page: "project", id: project.id, label: project.name }} />
      <ProjectHeaderSetter projectName={project.name} />
      <div className="crm-mobile-bottom-clearance flex min-h-0 flex-1 flex-col overflow-y-auto bg-surface-app">
        <ProjectWorkspaceHeader project={project} counts={counts} can={can} />
        {children}
      </div>
    </>
  );
}
