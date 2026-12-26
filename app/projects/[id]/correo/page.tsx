import { redirect } from "next/navigation";
import ProjectInboxView from "@/src/components/ProjectInboxView";
import ProjectNoAccess from "@/src/components/ProjectNoAccess";
import { requireProject } from "@/src/lib/project-info";

export default async function ProjectEmailPage(props: { params: Promise<{ id: string }> }) {
  const { project, can } = await requireProject((await props.params).id);
  if (!can.mail) return <ProjectNoAccess module="Correo" />;
  if (!project.mailAccount) redirect(`/projects/${project.id}`);
  return <ProjectInboxView companyId={project.mailAccount.id} />;
}
