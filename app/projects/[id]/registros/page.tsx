import ProjectSubmissionsView from "@/src/components/ProjectSubmissionsView";
import { requireProject } from "@/src/lib/project-info";

export default async function ProjectRegistrosPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ formId?: string | string[] }> }) {
  const { project } = await requireProject((await props.params).id);
  const { formId } = await props.searchParams;
  return <ProjectSubmissionsView fetchUrl={`/api/projects/${project.id}/submissions`} initialFormId={typeof formId === "string" ? formId : undefined} />;
}
