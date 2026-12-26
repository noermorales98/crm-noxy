"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Button, ErrorState, Skeleton } from "@/src/components/ui";
import { KbDialog } from "@/src/components/kb/KbDialog";
import type { KbTarget } from "@/src/hooks/useKbActions";
import { kbRequest } from "@/src/lib/kb-client";
import { kbInside, kbIsShared, type KbListRow } from "@/src/lib/kb-list";
import { TRASH_DAYS } from "@/src/lib/kb-trash-plan";

const count = (n: number, one: string, many: string) => (n > 0 ? `${n} ${n === 1 ? one : many}` : "");
const both = (docs: number, folders: number) => [count(docs, "documento", "documentos"), count(folders, "carpeta", "carpetas")].filter(Boolean).join(" y ");

/** Borrar una página o carpeta. Si tiene algo dentro, se elige entre conservarlo o que se vaya con ella. */
export function KbRemoveDialog({ page, onRemove, onClose }: { page: KbTarget; onRemove: (withContents: boolean, insideIds: string[]) => void; onClose: () => void }) {
  const id = useId();
  const [pages, setPages] = useState<KbListRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [withContents, setWithContents] = useState(false);

  const load = useCallback(async () => {
    const result = await kbRequest<KbListRow[]>("/api/kb?all=true", "No se pudo leer lo que hay dentro");
    if (result.ok) setPages(result.data);
    setFailed(!result.ok);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load]);

  const { visible, inside, home } = useMemo(() => {
    const all = pages ?? [];
    const self = all.find((item) => item.id === page.id);
    const parent = self?.parentId ? all.find((item) => item.id === self.parentId) : undefined;
    return { visible: kbIsShared(new Map(all.map((item) => [item.id, item])), page.id), inside: kbInside(all, page.id), home: parent ? `a «${parent.title || "Sin título"}», donde ${page.isFolder ? "estaba esta carpeta" : "estaba esta página"}` : "al inicio de Docs" };
  }, [pages, page]);
  const total = inside.docs + inside.folders;
  const name = page.title || "Sin título";
  const what = page.isFolder ? "la carpeta" : "la página";

  const submit = () => {
    onRemove(total > 0 && withContents, inside.ids);
    onClose();
  };

  const option = (value: boolean, label: string, detail: string) => (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-3 hover:bg-nav-hover">
      <input type="radio" name={`${id}-inside`} checked={withContents === value} onChange={() => setWithContents(value)} className="mt-0.5 size-4 min-h-0! min-w-0! shrink-0 accent-[var(--color-action-ink)]" />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        <span className="mt-0.5 block text-sm text-text-secondary">{detail}</span>
      </span>
    </label>
  );

  return (
    <KbDialog
      open
      onClose={onClose}
      title={page.isFolder ? `Eliminar la carpeta «${name}»` : `Eliminar «${name}»`}
      description={pages && total > 0 ? `Tiene ${both(inside.docs, inside.folders)} dentro.` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant="danger" disabled={!pages} onClick={submit}>{total > 0 && withContents ? "Eliminar todo" : `Eliminar ${what}`}</Button>
        </>
      }
    >
      {failed ? (
        <ErrorState title="No se pudo leer lo que hay dentro" onRetry={() => void load()} />
      ) : !pages ? (
        <Skeleton shape="rows" count={2} label="Leyendo lo que hay dentro" />
      ) : (
        <div className="flex flex-col gap-4">
          {total > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Qué hacer con lo de dentro</legend>
              <div className="divide-y divide-line rounded-control border border-line">
                {option(false, "Conservarlo", `Pasa ${home}, en el mismo orden.`)}
                {option(
                  true,
                  "Eliminarlo también",
                  `Se ${total === 1 ? "elimina" : "eliminan"} ${both(inside.docs, inside.folders)}.${inside.shared > 0 ? ` ${inside.shared} ${inside.shared === 1 ? "se puede abrir desde fuera y dejará" : "se pueden abrir desde fuera y dejarán"} de verse.` : ""}`,
                )}
              </div>
            </fieldset>
          )}
          <p className="text-sm text-text-secondary">
            {visible && `Quien ${page.isFolder ? "la abre" : "la lee"} desde fuera dejará de verla. `}
            Se guarda {TRASH_DAYS} días en la papelera por si quieres recuperarla.
          </p>
        </div>
      )}
    </KbDialog>
  );
}
