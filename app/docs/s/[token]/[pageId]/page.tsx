"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import KbPublicViewer, { PublicLoadingShell, PublicProblem, type PublicTreeNode } from "@/src/components/kb/KbPublicViewer";
import { kbRequest } from "@/src/lib/kb-client";
import type { KbShareRole } from "@prisma/client";

type ShareMeta = { role: KbShareRole; page: { id: string; title: string; isFolder: boolean }; tree: PublicTreeNode[] };

export default function PublicSharePageView() {
  const params = useParams();
  const token = params?.token as string;
  const pageId = params?.pageId as string;
  const [shareMeta, setShareMeta] = useState<ShareMeta | null>(null);
  const [problem, setProblem] = useState<"missing" | "failed" | null>(null);

  const load = useCallback(async () => {
    const result = await kbRequest<ShareMeta>(`/api/public/kb/share/${token}`, "No se pudo abrir");
    if (result.ok) setShareMeta({ ...result.data, tree: result.data.tree ?? [] });
    setProblem(result.ok ? null : result.status === 404 || result.status === 403 ? "missing" : "failed");
  }, [token]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load]);

  if (problem) return <PublicProblem missing={problem === "missing"} onRetry={() => { setProblem(null); void load(); }} />;
  if (!shareMeta) return <PublicLoadingShell />;

  return <KbPublicViewer key={pageId} token={token} pageId={pageId} shareMeta={shareMeta} />;
}
