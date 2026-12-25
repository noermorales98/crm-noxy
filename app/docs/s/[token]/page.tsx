"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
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
          <div className="space-y-1">
            {meta.tree.map((node) => (
              <Link
                key={node.id}
                href={`/docs/s/${token}/${node.id}`}
                className="flex items-center min-h-12 gap-3 px-3 py-2 rounded-control hover:bg-nav-hover transition-colors"
              >
                <PageIcon
                  emoji={node.emoji}
                  iconColor={node.iconColor}
                  iconBg={node.iconBg}
                  isFolder={node.isFolder}
                  size={18}
                  block
                />
                <span className="flex-1 text-sm font-medium">{node.title || "Sin título"}</span>
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary" />
              </Link>
            ))}
          </div>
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
