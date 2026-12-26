"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import PageIcon from "@/src/components/kb/PageIcon";
import { Block, Button, DataList, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { useKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { useLoad } from "@/src/hooks/useLoad";
import { createKbPage } from "@/src/lib/kb-client";
import { kbTimeAgo } from "@/src/lib/kb-time";
import { hasPermission } from "@/src/lib/permissions";

type Relation = { id: string; page: { id: string; title: string; emoji: string | null; iconColor: string | null; iconBg: string | null; isFolder: boolean; updatedAt: string; parent: { title: string } | null } };

/** Documentos relacionados con un cliente, en su ficha. Lo que se crea aquí queda relacionado con él. */
export function ClientDocs({ clientId }: { clientId: string }) {
  const { data: session } = useSession();
  return hasPermission(session?.role, session?.permissions, "kb") ? <Docs clientId={clientId} /> : null;
}

function Docs({ clientId }: { clientId: string }) {
  const router = useRouter();
  const kb = useKbContext();
  const { addToast } = useToast();
  const { data, error, loading, retry } = useLoad<Relation[]>("leer los documentos", `/api/kb/relations?entityType=CLIENT&entityId=${encodeURIComponent(clientId)}`);
  const [creating, setCreating] = useState(false);

  const create = async () => {
    if (creating) return;
    setCreating(true);
    const result = await createKbPage({ isFolder: false, parentId: null, clientId });
    if (result.ok) void kb.syncTree({ type: "create", parentId: null });
    if (result.ok) return router.push(`/kb/${result.data.id}`);
    setCreating(false);
    addToast(result.error, "error", { label: "Reintentar", onClick: () => void create() });
  };

  return (
    <Block title="Documentos" action={{ label: creating ? "Creando…" : "Nuevo documento", onClick: () => void create() }}>
      {loading ? (
        <Skeleton shape="rows" count={2} label="Leyendo los documentos" />
      ) : !data ? (
        <ErrorState title={error} onRetry={retry} />
      ) : (
        <DataList
          label="Documentos del cliente"
          rows={data}
          getKey={(relation) => relation.id}
          empty={<EmptyState title="Sin documentos" body="Propuestas, guías y notas de este cliente. También salen aquí las reuniones que guardes en Docs." action={<Button loading={creating} onClick={() => void create()}>Nuevo documento</Button>} />}
          renderRow={({ page }) => (
            <Link href={`/kb/${page.id}`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <PageIcon emoji={page.emoji} iconColor={page.iconColor} iconBg={page.iconBg} isFolder={page.isFolder} size={16} block className="shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-text-primary">{page.title || "Sin título"}</span>
                <span className="block truncate text-xs text-text-secondary">{page.parent?.title || "Inicio de Docs"} · {kbTimeAgo(page.updatedAt)}</span>
              </span>
            </Link>
          )}
        />
      )}
    </Block>
  );
}
