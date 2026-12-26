"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import type { KbTreeNodeDto } from "@/src/components/kb/KbFolderView";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { flattenKbDocuments, slugifyPdfFilename } from "@/src/lib/kb-pdf-tree";
import { fetchPagesForExport, renderPagesToPdf } from "@/src/lib/kb-pdf-export";
import { useToast } from "@/src/context/ToastContext";
import { Button, CheckRow } from "@/src/components/ui";

const MOVE = "flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary-strong outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-30 lg:size-10";

/** Un PDF con las páginas elegidas, en el orden que se ve aquí. Se monta al abrir. */
export default function KbFolderPdfExportModal({ onClose, folderTitle, tree }: { onClose: () => void; folderTitle: string; tree: KbTreeNodeDto[] }) {
  const { addToast } = useToast();
  const [items, setItems] = useState(() => flattenKbDocuments(tree).map((doc) => ({ ...doc, selected: true })));
  const [generating, setGenerating] = useState(false);
  const selected = items.filter((item) => item.selected);
  const all = selected.length === items.length;

  const move = (index: number, step: -1 | 1) =>
    setItems((prev) => {
      const next = [...prev];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });

  const download = async () => {
    setGenerating(true);
    try {
      const pages = await fetchPagesForExport(selected.map((item) => item.id));
      await renderPagesToPdf(pages, `${slugifyPdfFilename(folderTitle)}.pdf`);
      addToast("PDF descargado", "success");
      onClose();
    } catch (error) {
      console.error("[KbFolderPdfExport]", error);
      addToast("No se generó el PDF", "error", { label: "Reintentar", onClick: () => void download() });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <KbDialog
      open
      onClose={onClose}
      title="Descargar PDF"
      description="Un solo archivo con las páginas marcadas, en este orden."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button loading={generating} disabled={selected.length === 0} onClick={() => void download()}>{generating ? "Generando…" : `Descargar ${selected.length === 1 ? "1 página" : `${selected.length} páginas`}`}</Button>
        </>
      }
    >
      <Button size="sm" variant="ghost" className="mb-2" onClick={() => setItems((prev) => prev.map((item) => ({ ...item, selected: !all })))}>{all ? "Desmarcar todas" : "Marcar todas"}</Button>
      <ul className="-mx-2">
        {items.map((item, index) => (
          <li key={item.id} className="flex items-center">
            <div className="min-w-0 flex-1">
              <CheckRow checked={item.selected} onChange={(checked) => setItems((prev) => prev.map((other) => (other.id === item.id ? { ...other, selected: checked } : other)))} label={item.title} />
            </div>
            <button type="button" className={MOVE} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Subir «${item.title}»`}><HugeiconsIcon icon={ArrowUp01Icon} size={15} /></button>
            <button type="button" className={MOVE} disabled={index === items.length - 1} onClick={() => move(index, 1)} aria-label={`Bajar «${item.title}»`}><HugeiconsIcon icon={ArrowDown01Icon} size={15} /></button>
          </li>
        ))}
      </ul>
    </KbDialog>
  );
}
