"use client";

import { useMemo, useState } from "react";
import PageIcon from "@/src/components/kb/PageIcon";
import KbIconPicker from "@/src/components/kb/KbIconPicker";
import KbFolderPdfExportModal from "@/src/components/kb/KbFolderPdfExportModal";
import { KbRecents, KbRow } from "@/src/components/kb/KbRow";
import { KbFolderReader, useKbFolderReader } from "@/src/components/kb/KbFolderReader";
import { KbTitleField } from "@/src/components/kb/KbTitleField";
import type { KbFolderStats } from "@/src/lib/kb-folder-stats";
import type { KbIconSelection } from "@/src/lib/kb-icons";
import { useOptionalKbContext } from "@/src/context/KbContext";
import { useKbActions } from "@/src/hooks/useKbActions";
import { useKbUpload } from "@/src/hooks/useKbUpload";
import { Button, DataList, EmptyState } from "@/src/components/ui";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Download01Icon, FolderAddIcon, HeadphonesIcon, Upload01Icon } from "@hugeicons/core-free-icons";

export interface KbTreeNodeDto {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  isFolder: boolean;
  isPublished: boolean;
  updatedAt: string;
  children: KbTreeNodeDto[];
}

export interface KbChildRow {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  isFolder: boolean;
  isPublished: boolean;
  updatedAt: string;
  isShared?: boolean;
  _count?: { children: number; suggestions?: number };
}

interface Props {
  folderId: string;
  title: string;
  emoji: string;
  iconColor: string | null;
  iconBg: string | null;
  folderStats: KbFolderStats | null;
  childRows: KbChildRow[];
  tree: KbTreeNodeDto[];
  /** La carpeta se abre con un enlace: todo lo de dentro también. */
  isShared: boolean;
  onTitleChange: (title: string) => void;
  onIconChange: (selection: KbIconSelection) => void;
}

/** Todas las páginas (no carpetas) de la carpeta, a cualquier nivel, con la subcarpeta donde están. */
function flattenDocs(nodes: KbTreeNodeDto[], path: string[] = [], parentId: string | null = null): Array<KbTreeNodeDto & { location: string; parentId: string | null }> {
  return nodes.flatMap((node) => [
    ...(node.isFolder ? [] : [{ ...node, location: path.join(" / "), parentId }]),
    ...flattenDocs(node.children, [...path, node.title || "Sin título"], node.id),
  ]);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function KbFolderView({ folderId, title, emoji, iconColor, iconBg, folderStats, childRows, tree, isShared, onTitleChange, onIconChange }: Props) {
  const kb = useOptionalKbContext();
  const { create, creating } = useKbActions();
  const upload = useKbUpload(folderId);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  const hidden = kb?.hiddenIds;
  const reader = useKbFolderReader(folderId, tree, hidden);
  const rows = childRows.filter((row) => !hidden?.has(row.id));
  // Con pocas páginas repetiría la lista de abajo, así que solo sale desde 5.
  const recent = useMemo(() => {
    const docs = flattenDocs(tree).filter((doc) => !hidden?.has(doc.id));
    if (docs.length < 5) return [];
    return docs
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 4)
      .map((doc) => ({ ...doc, childCount: 0 }));
  }, [tree, hidden]);

  const createButtons = (
    <>
      <Button variant="secondary" onClick={upload.pick}>
        <HugeiconsIcon icon={Upload01Icon} size={16} aria-hidden="true" /> Subir archivos
      </Button>
      <Button variant="secondary" disabled={creating} onClick={() => void create(true, folderId)}>
        <HugeiconsIcon icon={FolderAddIcon} size={16} aria-hidden="true" /> Nueva carpeta
      </Button>
      <Button disabled={creating} onClick={() => void create(false, folderId)}>
        <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" /> Nueva página
      </Button>
    </>
  );

  return (
    <div {...upload.dropProps} className="min-h-full py-6" style={{ paddingInline: "max(clamp(16px, 4vw, 40px), calc((100% - 800px) / 2))" }}>
      <div className="mb-6 flex items-start gap-3">
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          aria-label="Cambiar el icono de la carpeta"
          title="Cambiar el icono"
          className="flex size-11 lg:size-10 shrink-0 items-center justify-center rounded-control outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-focus"
        >
          <PageIcon emoji={emoji} iconColor={iconColor} iconBg={iconBg} isFolder size={28} block />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="sr-only">{title || "Sin título"}</h1>
          <KbTitleField
            value={title}
            onChange={onTitleChange}
            placeholder="Nombre de la carpeta"
            label="Nombre de la carpeta"
            className="text-2xl font-semibold leading-tight text-text-primary sm:text-3xl"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
          />
          {folderStats && (
            <p className="mt-1 text-sm text-text-secondary">
              {plural(folderStats.totalPages, "página", "páginas")}
              {folderStats.directFolders > 0 && ` · ${plural(folderStats.directFolders, "subcarpeta", "subcarpetas")}`}
              {folderStats.publishedPages > 0 && ` · ${plural(folderStats.publishedPages, "lista", "listas")}`}
            </p>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {createButtons}
          {(folderStats?.totalPages ?? 0) > 0 && (
            <>
              <Button variant="ghost" loading={reader.opening} onClick={(event) => void reader.open(event.currentTarget)}>
                <HugeiconsIcon icon={HeadphonesIcon} size={16} aria-hidden="true" /> Escuchar
              </Button>
              <Button variant="ghost" onClick={() => setPdfOpen(true)}>
                <HugeiconsIcon icon={Download01Icon} size={16} aria-hidden="true" /> Descargar PDF
              </Button>
            </>
          )}
        </div>
      )}

      <KbRecents id="kb-folder-recientes" pages={recent} />

      <section aria-labelledby="kb-folder-contenido" className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
        <header className="flex min-h-14 items-center gap-2 border-b border-line px-4 sm:px-5">
          <h2 id="kb-folder-contenido" className="text-base font-semibold text-text-primary">En esta carpeta</h2>
          <span className="text-sm tabular-nums text-text-secondary">{rows.length}</span>
        </header>
        <DataList
          label="En esta carpeta"
          rows={rows}
          getKey={(row) => row.id}
          renderRow={(row) => <KbRow page={{ ...row, parentId: folderId, childCount: row._count?.children ?? 0, pendingCount: row._count?.suggestions }} shared={isShared || Boolean(row.isShared)} />}
          empty={<EmptyState title="Esta carpeta está vacía" body="Crea aquí la primera página, o una carpeta para agrupar varias." action={<div className="flex flex-wrap justify-center gap-2">{createButtons}</div>} />}
        />
      </section>

      {upload.element}
      {reader.first && <KbFolderReader folderId={folderId} title={title || "Sin título"} docs={reader.docs} first={reader.first} onClose={reader.close} />}
      {pickerOpen && <KbIconPicker isFolder currentEmoji={emoji} currentIconColor={iconColor} currentIconBg={iconBg} onSelect={onIconChange} onClose={() => setPickerOpen(false)} />}
      {pdfOpen && <KbFolderPdfExportModal onClose={() => setPdfOpen(false)} folderTitle={title} tree={tree} />}
    </div>
  );
}
