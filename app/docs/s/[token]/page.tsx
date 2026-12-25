"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { kbRequest } from "@/src/lib/kb-client";
import PageIcon from "@/src/components/kb/PageIcon";
import { PublicLoadingShell, PublicProblem, type PublicTreeNode } from "@/src/components/kb/KbPublicViewer";
import type { KbShareRole } from "@prisma/client";

type ShareMeta = {
  role: KbShareRole;
  page: { id: string; title: string; isFolder: boolean };
  includeChildren: boolean;
  tree: PublicTreeNode[];
};

/** Los documentos se abren; las subcarpetas enseñan debajo lo que tienen dentro, a cualquier nivel. */
function TreeList({ token, nodes }: { token: string; nodes: PublicTreeNode[] }) {
  return (
    <ul className="space-y-1">
      {nodes.map((node) => {
        const title = node.title || "Sin título";
        const icon = <PageIcon emoji={node.emoji} iconColor={node.iconColor} iconBg={node.iconBg} isFolder={node.isFolder} size={18} block />;
        if (!node.isFolder) {
          return (
            <li key={node.id}>
              <Link href={`/docs/s/${token}/${node.id}`} className="flex min-h-12 items-center gap-3 rounded-control px-3 py-2 outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus">
                {icon}
                <span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{title}</span>
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary" />
              </Link>
            </li>
          );
        }
        return (
          <li key={node.id}>
            <details open className="group/folder">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-control px-3 py-2 outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
                {icon}
                <span className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">{title}</span>
                <HugeiconsIcon icon={ArrowDown01Icon} size={16} aria-hidden="true" className="shrink-0 -rotate-90 text-text-secondary group-open/folder:rotate-0" />
              </summary>
              <div className="ml-5 border-l border-line pl-2">
                {node.children.length > 0 ? <TreeList token={token} nodes={node.children} /> : <p className="px-3 py-3 text-sm text-text-secondary">Esta carpeta está vacía.</p>}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function FolderLanding({ token, meta }: { token: string; meta: ShareMeta }) {
  const firstPage = findFirstPage(meta.tree);

  return (
    <div className="min-h-screen bg-surface-elevated flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <h1 className="text-2xl font-bold mb-2">{meta.page.title}</h1>
        <p className="text-sm text-text-secondary mb-6">Elige un documento</p>
        {meta.tree.length === 0 ? (
          <p className="text-sm text-text-secondary">Aún no hay documentos aquí.</p>
        ) : (
          <TreeList token={token} nodes={meta.tree} />
        )}
        {firstPage && (
          <Link
            href={`/docs/s/${token}/${firstPage.id}`}
            className="mt-6 inline-flex min-h-11 items-center text-sm font-medium underline"
          >
            Abrir primer documento
          </Link>
        )}
      </div>
    </div>
  );
}

function findFirstPage(nodes: PublicTreeNode[]): PublicTreeNode | null {
  for (const n of nodes) {
    if (!n.isFolder) return n;
    const child = findFirstPage(n.children);
    if (child) return child;
  }
  return null;
}

export default function PublicShareRootPage() {
  const params = useParams();
  const router = useRouter();
  const token = params?.token as string;
  const [meta, setMeta] = useState<ShareMeta | null>(null);
  const [problem, setProblem] = useState<"missing" | "failed" | null>(null);

  const load = useCallback(async () => {
    const result = await kbRequest<ShareMeta>(`/api/public/kb/share/${token}`, "No se pudo abrir");
    if (!result.ok) {
      setProblem(result.status === 404 || result.status === 403 ? "missing" : "failed");
      return;
    }
    if (result.data.page.isFolder) setMeta(result.data);
    else router.replace(`/docs/s/${token}/${result.data.page.id}`);
  }, [token, router]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load]);

  if (problem) return <PublicProblem missing={problem === "missing"} onRetry={() => { setProblem(null); void load(); }} />;
  if (!meta) return <PublicLoadingShell />;

  return <FolderLanding token={token} meta={meta} />;
}
