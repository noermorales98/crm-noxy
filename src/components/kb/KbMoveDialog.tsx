"use client";

import { useCallback, useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Folder01Icon, Home01Icon } from "@hugeicons/core-free-icons";
import { ErrorState, Skeleton } from "@/src/components/ui";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { kbRequest } from "@/src/lib/kb-client";
import { kbMoveTargets, kbSharedThrough, type KbListRow } from "@/src/lib/kb-list";
import type { KbTarget } from "@/src/hooks/useKbActions";

const ROW =
  "flex min-h-11 w-full items-center gap-2.5 rounded-control pr-3 text-left text-sm text-text-primary outline-none hover:bg-nav-hover focus-visible:bg-nav-hover disabled:cursor-default disabled:text-text-secondary disabled:hover:bg-transparent";

/** Elegir la carpeta de destino. Se monta al abrir: siempre lee las carpetas que hay ahora. */
export function KbMoveDialog({ page, onMove, onClose }: { page: KbTarget; onMove: (destinationId: string | null) => Promise<boolean>; onClose: () => void }) {
  const [pages, setPages] = useState<KbListRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    const result = await kbRequest<KbListRow[]>("/api/kb?all=true", "No se pudieron leer las carpetas");
    if (result.ok) setPages(result.data);
    setFailed(!result.ok);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load]);

  const choose = async (destinationId: string | null) => {
    setMoving(true);
    const ok = await onMove(destinationId);
    setMoving(false);
    if (ok) onClose();
  };

  const byId = new Map((pages ?? []).map((item) => [item.id, item]));

  return (
    <KbDialog open onClose={onClose} title={`Mover «${page.title || "Sin título"}»`} description="Elige la carpeta de destino.">
      {failed ? (
        <ErrorState title="No se pudieron leer las carpetas" onRetry={() => void load()} />
      ) : !pages ? (
        <Skeleton shape="rows" count={4} label="Cargando carpetas" />
      ) : (
        <ul className="-mx-2 flex flex-col">
          <li>
            <button type="button" className={ROW} style={{ paddingLeft: 12 }} disabled={moving || page.parentId === null} onClick={() => void choose(null)}>
              <HugeiconsIcon icon={Home01Icon} size={16} aria-hidden="true" className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">Inicio de Docs</span>
              {page.parentId === null && <span className="text-xs">Está aquí</span>}
            </button>
          </li>
          {kbMoveTargets(pages, page.id).map(({ page: folder, depth }) => (
            <li key={folder.id}>
              <button
                type="button"
                className={ROW}
                style={{ paddingLeft: 12 + Math.min(depth, 5) * 16 }}
                disabled={moving || page.parentId === folder.id}
                onClick={() => void choose(folder.id)}
              >
                <HugeiconsIcon icon={Folder01Icon} size={16} aria-hidden="true" className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">{folder.title || "Sin título"}</span>
                {kbSharedThrough(byId, folder.id).length > 0 && <span className="shrink-0 text-xs font-medium text-success">Compartida</span>}
                {page.parentId === folder.id && <span className="text-xs">Está aquí</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </KbDialog>
  );
}
