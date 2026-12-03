import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import SocialHubView from "@/src/components/social/SocialHubView";

export const dynamic = "force-dynamic";

export default async function SocialHubPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const orgId = (session as { currentOrganizationId?: string | null }).currentOrganizationId;
  if (!orgId) redirect("/");
  const role = ((session as { role?: string | null }).role ?? null) as string | null;

  const clients = await prisma.contentClient.findMany({ where: { organizationId: orgId }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 });

  return (
    <div className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-y-auto">
      <Suspense fallback={null}>
        <SocialHubView role={role} clients={clients} />
      </Suspense>
    </div>
  );
}
