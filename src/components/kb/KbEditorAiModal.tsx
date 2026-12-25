"use client";

import { KbDialog } from "@/src/components/kb/KbDialog";
import { Button, Skeleton } from "@/src/components/ui";

export type KbAiAction = "summarize" | "improve" | "continue" | "draft";

export const AI_RESULT_TITLES: Record<KbAiAction, string> = {
  summarize: "Resumen",
  improve: "Texto mejorado",
  continue: "Continuación",
  draft: "Texto redactado",
};

type Props = {
  title: string;
  loading: boolean;
  result: string;
  /** Texto elegido sobre el que trabajó; `null` si no se eligió nada. */
  selection: string | null;
  usesWholePage: boolean;
  onClose: () => void;
  onInsert: () => void;
  onReplace?: () => void;
  onReplaceAll: () => void;
  onCopy: () => void;
};

export default function KbEditorAiModal({ title, loading, result, selection, usesWholePage, onClose, onInsert, onReplace, onReplaceAll, onCopy }: Props) {
  return (
    <KbDialog
      open
      onClose={onClose}
      title={loading ? "Escribiendo…" : title}
      description={selection ? <span className="line-clamp-1">Sobre: «{selection}»</span> : usesWholePage ? "Sobre toda la página." : undefined}
      className="sm:max-w-2xl"
      footer={
        loading ? (
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onCopy}>Copiar</Button>
            <Button variant="ghost" onClick={onReplaceAll}>Reemplazar toda la página</Button>
            {onReplace && <Button variant="secondary" onClick={onReplace}>Reemplazar lo elegido</Button>}
            <Button onClick={onInsert}>{selection ? "Insertar debajo" : "Añadir al final"}</Button>
          </>
        )
      }
    >
      {loading ? <Skeleton shape="rows" count={4} label="La IA está escribiendo" /> : <div className="whitespace-pre-wrap text-sm leading-relaxed">{result}</div>}
    </KbDialog>
  );
}
