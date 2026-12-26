import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isAgentId } from "@/src/lib/ai-agents";
import NewChat from "./_components/NewChat";

export default async function AssistantNewPage({ searchParams }: { searchParams: Promise<{ agente?: string | string[] }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const orgId = (session as { currentOrganizationId?: string }).currentOrganizationId;
  if (!orgId) redirect("/");

  // ?agente=… abre el chat de ese agente; sin agente (o uno que no existe) se ve el equipo.
  const { agente } = await searchParams;
  const initialAgent = isAgentId(agente) ? agente : null;

  return <NewChat key={initialAgent ?? "equipo"} initialAgent={initialAgent} />;
}
