import ProjectDocsManager from "@/src/components/ProjectDocsManager";
import ProjectNoAccess from "@/src/components/ProjectNoAccess";
import { requireProject } from "@/src/lib/project-info";

export default async function ProjectDocsPage(props: { params: Promise<{ id: string }> }) {
  const { project, can } = await requireProject((await props.params).id);
  if (!can.kb) return <ProjectNoAccess module="Docs" />;
  return <ProjectDocsManager projectId={project.id} projectName={project.name} />;
}
