"use client";

import { useRef, useState, type DragEvent } from "react";
import { FolderUploadIcon, Upload01Icon } from "@hugeicons/core-free-icons";
import type { ActionMenuItem } from "@/src/components/ui";
import { KbUploadDialog } from "@/src/components/kb/KbUploadDialog";
import { useToast } from "@/src/context/ToastContext";
import type { UploadSource } from "@/src/lib/kb-upload";
import { droppedSources } from "@/src/lib/kb-upload-drop";

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/**
 * Subir archivos Markdown, o carpetas enteras, con un botón o arrastrándolos. `element` lleva el selector y la ventana: hay que pintarlo.
 * `folderId`: la carpeta abierta, que es el destino de partida; sin ella se sugiere una.
 */
export function useKbUpload(folderId: string | null = null, onNavigate?: () => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const { addToast } = useToast();
  const [sources, setSources] = useState<UploadSource[] | null>(null);
  const [dragging, setDragging] = useState(false);

  const element = (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".md,.markdown,text/markdown"
        hidden
        aria-label="Elegir archivos Markdown"
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])];
          // Vaciarlo deja elegir otra vez el mismo archivo.
          event.target.value = "";
          if (chosen.length > 0) setSources(chosen.map((file) => ({ file, path: file.name })));
        }}
      />
      <input
        ref={folderRef}
        type="file"
        multiple
        // Con esto el navegador deja elegir una carpeta, y cada archivo trae su ruta dentro de ella.
        {...{ webkitdirectory: "" }}
        hidden
        aria-label="Elegir una carpeta con archivos Markdown"
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])];
          event.target.value = "";
          if (chosen.length > 0) setSources(chosen.map((file) => ({ file, path: file.webkitRelativePath || file.name })));
        }}
      />
      {dragging && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-4 bottom-6 z-[70] mx-auto flex w-fit max-w-full items-center rounded-surface border border-line bg-surface-elevated px-5 py-3 text-sm font-medium text-text-primary">
          Suelta los archivos .md o la carpeta para subirlos
        </div>
      )}
      {sources && <KbUploadDialog sources={sources} folderId={folderId} onNavigate={onNavigate} onClose={() => setSources(null)} />}
    </>
  );

  const dropProps = {
    onDragEnter: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth.current += 1;
      setDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    },
    onDragLeave: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth.current = 0;
      setDragging(false);
      droppedSources(event.dataTransfer).then(
        (dropped) => {
          // Con la ventana ya abierta no se cambia lo que se está subiendo.
          if (dropped.length > 0) setSources((current) => current ?? dropped);
          else addToast("Esa carpeta está vacía", "error");
        },
        () => addToast("No se pudo leer la carpeta", "error"),
      );
    },
  };

  const pick = () => inputRef.current?.click();
  const pickFolder = () => folderRef.current?.click();
  const menuItems: ActionMenuItem[] = [
    { key: "files", label: "Subir archivos", icon: Upload01Icon, onSelect: pick },
    { key: "folder", label: "Subir carpeta", icon: FolderUploadIcon, onSelect: pickFolder },
  ];

  return { pick, pickFolder, menuItems, element, dropProps };
}
