"use client";

import { useRef, useState, type DragEvent } from "react";
import { KbUploadDialog } from "@/src/components/kb/KbUploadDialog";

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/**
 * Subir archivos Markdown con un botón o arrastrándolos. `element` lleva el selector y la ventana: hay que pintarlo.
 * `folderId`: la carpeta abierta, que es el destino de partida; sin ella se sugiere una.
 */
export function useKbUpload(folderId: string | null = null, onNavigate?: () => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [files, setFiles] = useState<File[] | null>(null);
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
          if (chosen.length > 0) setFiles(chosen);
        }}
      />
      {dragging && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-4 bottom-6 z-[70] mx-auto flex w-fit max-w-full items-center rounded-surface border border-line bg-surface-elevated px-5 py-3 text-sm font-medium text-text-primary">
          Suelta los archivos .md para subirlos
        </div>
      )}
      {files && <KbUploadDialog files={files} folderId={folderId} onNavigate={onNavigate} onClose={() => setFiles(null)} />}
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
      const dropped = [...event.dataTransfer.files];
      // Con la ventana ya abierta no se cambia lo que se está subiendo.
      if (dropped.length > 0) setFiles((current) => current ?? dropped);
    },
  };

  return { pick: () => inputRef.current?.click(), element, dropProps };
}
