import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isDbUnavailableError } from "@/src/lib/db";
import DbUnavailableNotice from "@/src/components/DbUnavailableNotice";
import AgencyCards from "@/src/components/AgencyCards";
import AgencyRetry from "@/src/components/AgencyRetry";
import AgencyNewClient from "@/src/components/AgencyNewClient";
import { EmptyState, Enter, PageHeader, StatStrip } from "@/src/components/ui";
import { loadAgencyCards } from "@/src/lib/agency-service";
import type { AgencyCard } from "@/src/lib/agency-panel";
import { hasPermission, type ModulePermissions, type RoleName } from "@/src/lib/permissions";

type Claims = { currentOrganizationId?: string | null; role?: RoleName | null; permissions?: Partial<ModulePermissions> | null };

export default async function ClientesPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const claims = session as unknown as Claims;
  if (!hasPermission(claims.role, claims.permissions, "agency")) redirect("/");

  let cards: AgencyCard[];
  try {
    cards = await loadAgencyCards(session.user.id, claims.currentOrganizationId ?? null);
  } catch (error) {
    if (!isDbUnavailableError(error)) throw error;
    return (
      <div className="crm-mobile-bottom-clearance flex flex-1 flex-col">
        <DbUnavailableNotice />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
          <h1 className="text-base font-semibold text-text-primary">No se pudieron cargar tus marcas</h1>
          <p className="max-w-sm text-center text-sm text-text-secondary">La base de datos no responde. Tus datos siguen guardados.</p>
          <AgencyRetry />
        </div>
      </div>
    );
  }

  const totals = cards.reduce(
    (acc, card) => ({ open: acc.open + card.openDeals, overdue: acc.overdue + card.overdueTasks, payments: acc.payments + card.pendingPayments }),
    { open: 0, overdue: 0, payments: 0 },
  );

  return (
    <main className="crm-mobile-bottom-clearance flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto bg-surface-app px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader title="Marcas" subtitle="Cada una con su propio pipeline, contactos y formularios. Arriba, las que tienen más pendientes." actions={cards.length > 0 ? <AgencyNewClient /> : undefined} />
      </Enter>
      {cards.length > 0 && <Enter index={1}>
        <StatStrip
          items={[
            { label: "Marcas", value: cards.length },
            { label: "Deals abiertos", value: totals.open },
            { label: "Tareas vencidas", value: totals.overdue, alert: totals.overdue > 0 },
            { label: "Cobros pendientes", value: totals.payments },
          ]}
        />
      </Enter>}
      <Enter index={2}>
        {cards.length === 0 ? (
          <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
            <EmptyState title="Aún no tienes marcas" body="Cada marca tiene su propio pipeline, contactos y formularios." action={<AgencyNewClient />} />
          </section>
        ) : (
          <AgencyCards cards={cards} />
        )}
      </Enter>
    </main>
  );
}
