import ProjectTasksView from "@/src/components/ProjectTasksView";
import { requireProject } from "@/src/lib/project-info";

export default async function ProjectTasksPage(props: { params: Promise<{ id: string }> }) {
  const { project } = await requireProject((await props.params).id);
  return <ProjectTasksView projectId={project.id} />;
}
