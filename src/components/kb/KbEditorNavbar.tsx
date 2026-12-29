"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon, ArrowRight01Icon, CheckmarkCircle02Icon, Clock01Icon, CloudUploadIcon, Delete02Icon, Download01Icon,
  Folder01Icon, FolderTransferIcon, HeadphonesIcon, Home01Icon, Message01Icon, PaintBoardIcon, PencilEdit01Icon, SourceCodeIcon, Tick02Icon,
} from "@hugeicons/core-free-icons";
import KbSharePanel, { type KbShareSummary } from "@/src/components/kb/KbSharePanel";
import { KbMoveDialog } from "@/src/components/kb/KbMoveDialog";
import { KbRemoveDialog } from "@/src/components/kb/KbRemoveDialog";
import { KbThemeDialog } from "@/src/components/kb/KbThemeDialog";
import { ActionMenu, buttonClass, type ActionMenuItem } from "@/src/components/ui";
import { useKbActions, type KbTarget } from "@/src/hooks/useKbActions";
import type { KbSaveState } from "@/src/hooks/useKbAutosave";
import { getMarkdownTheme, type KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";

export interface KbBreadcrumb {
  id: string;
  title: string;
  emoji: string | null;
}

export type KbViewMode = "edit" | "preview";

interface Props {
  page: KbTarget;
  pageTitle: string;
  ancestors: KbBreadcrumb[];
  share: KbShareSummary;
  onShareChange: (shared: { isShared: boolean; sharesChildren: boolean }) => void;
  isReady: boolean;
  onToggleReady: () => void;
  saveState: KbSaveState;
  draftKept: boolean;
  onRetrySave: () => void;
  mode: KbViewMode;
  onModeChange: (mode: KbViewMode) => void;
  asMarkdown: boolean;
  onEditMarkdown: () => void;
  markdownTheme: KbMarkdownThemeId;
  onMarkdownThemeChange: (theme: KbMarkdownThemeId) => void;
  pendingSuggestions: number;
  onOpenSuggestions: () => void;
  onDownloadPdf: () => void;
  pdfLoading: boolean;
  onOpenHistory: () => void;
  /** Leer en voz alta. `null`: no hay nada que leer. */
  onListen: (() => void) | null;
  listening: boolean;
  onSendToNotion: () => void;
  notionLoading: boolean;
}

const CRUMB = "inline-flex h-10 min-w-0 items-center rounded-control px-1.5 outline-none hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus";

/** Estado del guardado. Un fallo se dice siempre, también en el teléfono, y con su salida al lado. */
function SaveStatus({ state, draftKept, onRetry }: { state: KbSaveState; draftKept: boolean; onRetry: () => void }) {
  if (state === "error") {
    return (
      <span role="alert" className="flex shrink-0 items-center gap-1 text-xs font-medium text-danger" title={draftKept ? "Tu texto sigue guardado en este equipo." : undefined}>
        No se guardó
        <button type="button" onClick={onRetry} className="min-h-11 rounded-control px-1.5 font-semibold underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-focus lg:min-h-8">
          Reintentar
        </button>
      </span>
    );
  }
  const label =
    state === "conflict" ? "Sin guardar" : state === "saving" || state === "dirty" ? "Guardando…" : state === "saved" ? "Guardado" : "";
  return (
    <span role="status" className={`shrink-0 text-xs font-medium ${state === "conflict" ? "text-danger" : "text-text-secondary"}`}>
      {label}
    </span>
  );
}

export default function KbEditorNavbar({
  page, pageTitle, ancestors, share, onShareChange, isReady, onToggleReady, saveState, draftKept, onRetrySave, mode, onModeChange,
  asMarkdown, onEditMarkdown, markdownTheme, onMarkdownThemeChange, pendingSuggestions, onOpenSuggestions, onDownloadPdf, pdfLoading,
  onOpenHistory, onSendToNotion, notionLoading, onListen, listening,
}: Props) {
  const router = useRouter();
  const { move, remove } = useKbActions();
  const [dialog, setDialog] = useState<"theme" | "move" | "remove" | null>(null);
  const { isFolder } = page;
  const parent = ancestors[ancestors.length - 1];
  const title = pageTitle || "Sin título";

  const items: ActionMenuItem[] = [
    ...(isFolder
      ? []
      : [
          { key: "ready", label: isReady ? "Marcar en redacción" : "Marcar como lista", icon: isReady ? PencilEdit01Icon : CheckmarkCircle02Icon, onSelect: onToggleReady },
          { key: "theme", label: `Tema: ${getMarkdownTheme(markdownTheme).label}`, icon: PaintBoardIcon, onSelect: () => setDialog("theme") },
          { key: "markdown", label: "Editar en Markdown", icon: SourceCodeIcon, onSelect: onEditMarkdown, disabled: asMarkdown },
          { key: "history", label: "Historial", icon: Clock01Icon, onSelect: onOpenHistory },
          { key: "pdf", label: pdfLoading ? "Generando PDF…" : "Descargar PDF", icon: Download01Icon, onSelect: onDownloadPdf, disabled: pdfLoading },
          { key: "notion", label: notionLoading ? "Enviando a Notion…" : "Enviar a Notion", icon: CloudUploadIcon, onSelect: onSendToNotion, disabled: notionLoading },
        ]),
    { key: "move", label: "Mover", icon: FolderTransferIcon, onSelect: () => setDialog("move") },
    { key: "delete", label: "Eliminar", icon: Delete02Icon, tone: "danger", onSelect: () => setDialog("remove") },
  ];

  return (
    <div className="crm-safe-top relative z-30 shrink-0 border-b border-line bg-surface-elevated">
      <div className="flex h-14 items-center gap-1 px-1 sm:gap-2 sm:px-4 lg:h-12">
        {/* Teléfono: volver a donde está la página, no siempre al inicio. */}
        <Link
          href={parent ? `/kb/${parent.id}` : "/kb"}
          aria-label={`Volver a ${parent ? parent.title || "la carpeta" : "Docs"}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary-strong outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus sm:hidden"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} size={20} aria-hidden="true" />
        </Link>
        <nav aria-label="Ubicación" className="flex min-w-0 flex-1 items-center gap-0.5 text-sm text-text-secondary">
          <Link href="/kb" className={`${CRUMB} shrink-0 max-sm:hidden`}>Docs</Link>
          {ancestors.length > 0 && (
            <span className="flex shrink-0 items-center max-sm:hidden xl:hidden">
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} aria-hidden="true" className="opacity-60" />
              <AncestorMenu ancestors={ancestors} onOpen={(href) => router.push(href)} />
            </span>
          )}
          {ancestors.length > 1 && (
            <span className="flex shrink-0 items-center max-xl:hidden">
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} aria-hidden="true" className="opacity-60" />
              <AncestorMenu ancestors={ancestors.slice(0, -1)} onOpen={(href) => router.push(href)} />
            </span>
          )}
          {parent && (
            <span className="flex min-w-0 max-w-48 shrink items-center max-xl:hidden">
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} aria-hidden="true" className="shrink-0 opacity-60" />
              <Link href={`/kb/${parent.id}`} className={CRUMB}><span className="truncate">{parent.title || "Sin título"}</span></Link>
            </span>
          )}
          <HugeiconsIcon icon={ArrowRight01Icon} size={12} aria-hidden="true" className="shrink-0 opacity-60 max-sm:hidden" />
          <span aria-current="page" title={title} className="min-w-0 flex-1 truncate px-1 font-medium text-text-primary">{title}</span>
        </nav>

        <SaveStatus state={saveState} draftKept={draftKept} onRetry={onRetrySave} />

        {!isFolder && pendingSuggestions > 0 && (
          <button
            type="button"
            onClick={onOpenSuggestions}
            aria-label={`Ver sugerencias pendientes: ${pendingSuggestions}`}
            className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium text-text-primary outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus lg:h-10"
          >
            <HugeiconsIcon icon={Message01Icon} size={17} aria-hidden="true" />
            <span className="max-xl:hidden">Sugerencias</span>
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-action-primary px-1.5 text-xs font-semibold tabular-nums text-action-primary-foreground">{pendingSuggestions}</span>
          </button>
        )}

        {!isFolder && (
          <button
            type="button"
            // El texto elegido no se pierde al pulsar: la lectura empieza ahí.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onListen?.()}
            disabled={!onListen}
            aria-pressed={listening}
            aria-label="Escuchar"
            title={onListen ? "Escuchar. Con texto seleccionado, empieza ahí" : "No hay texto que leer"}
            className={`flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium text-text-primary outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-40 lg:h-10 ${listening ? "bg-nav-active" : ""}`}
          >
            <HugeiconsIcon icon={HeadphonesIcon} size={17} aria-hidden="true" />
            <span className="max-xl:hidden">Escuchar</span>
          </button>
        )}

        <KbSharePanel pageId={page.id} isFolder={isFolder} summary={share} onChange={onShareChange} />

        {!isFolder && (
          <>
            {/* Escritorio: leer o escribir. */}
            <div role="group" aria-label="Vista" className="flex shrink-0 items-center gap-0.5 rounded-control bg-surface-sidebar p-0.5 max-lg:hidden">
              {([
                ["Leer", "preview"],
                ["Escribir", "edit"],
              ] as const).map(([label, value]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => onModeChange(value)}
                  className={`h-9 rounded-[8px] px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus ${
                    mode === value ? "bg-surface-elevated font-semibold text-text-primary ring-1 ring-line" : "font-medium text-text-secondary-strong hover:text-text-primary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onModeChange(mode === "edit" ? "preview" : "edit")}
              className={buttonClass({ variant: mode === "edit" ? "primary" : "secondary", className: "px-3! lg:hidden" })}
            >
              {mode === "edit" ? <><HugeiconsIcon icon={Tick02Icon} size={16} aria-hidden="true" className="max-sm:hidden" />Listo</> : <><HugeiconsIcon icon={PencilEdit01Icon} size={16} aria-hidden="true" className="max-sm:hidden" />Editar</>}
            </button>
          </>
        )}

        <ActionMenu portal label="Más acciones" items={items} menuClassName="w-60" />
      </div>

      {dialog === "theme" && <KbThemeDialog value={markdownTheme} onChange={onMarkdownThemeChange} onClose={() => setDialog(null)} />}
      {dialog === "remove" && (
        <KbRemoveDialog page={{ ...page, title: pageTitle }} onRemove={(withContents, insideIds) => remove({ ...page, title: pageTitle }, withContents, insideIds)} onClose={() => setDialog(null)} />
      )}
      {dialog === "move" && <KbMoveDialog page={{ ...page, title: pageTitle }} onMove={(destinationId) => move(page, destinationId)} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** Carpetas intermedias plegadas en «⋯»: el nombre de la página nunca se queda sin sitio. */
function AncestorMenu({ ancestors, onOpen }: { ancestors: KbBreadcrumb[]; onOpen: (href: string) => void }) {
  return (
    <ActionMenu
      portal
      label="Carpetas que la contienen"
      items={[
        { key: "home", label: "Docs", icon: Home01Icon, onSelect: () => onOpen("/kb") },
        ...ancestors.map((folder) => ({ key: folder.id, label: folder.title || "Sin título", icon: Folder01Icon, onSelect: () => onOpen(`/kb/${folder.id}`) })),
      ]}
    />
  );
}
