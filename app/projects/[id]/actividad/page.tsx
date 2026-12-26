import ProjectActivityView from "@/src/components/ProjectActivityView";
import { requireProject } from "@/src/lib/project-info";

export default async function ProjectActivityPage(props: { params: Promise<{ id: string }> }) {
  const { project } = await requireProject((await props.params).id);
  return <ProjectActivityView projectId={project.id} />;
}
