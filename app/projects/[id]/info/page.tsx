import { redirect } from "next/navigation";

/** «Info» se fundió con el resumen; la dirección antigua lleva allí. */
export default async function ProjectInfoPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  redirect(`/projects/${id}`);
}
