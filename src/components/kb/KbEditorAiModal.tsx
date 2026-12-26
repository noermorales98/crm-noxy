"use client";

import { KbDialog } from "@/src/components/kb/KbDialog";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { Button, Skeleton } from "@/src/components/ui";
import { getMarkdownTheme, type KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";
import { stripMarkdown } from "@/src/lib/kb-search-snippet";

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
  theme: KbMarkdownThemeId;
  onClose: () => void;
  onInsert: () => void;
  onReplace?: () => void;
  onReplaceAll: () => void;
  onCopy: () => void;
};

export default function KbEditorAiModal({ title, loading, result, selection, usesWholePage, theme: themeId, onClose, onInsert, onReplace, onReplaceAll, onCopy }: Props) {
  const theme = getMarkdownTheme(themeId);
  return (
    <KbDialog
      open
      onClose={onClose}
      title={loading ? "Escribiendo…" : title}
      description={selection ? <span className="line-clamp-1">Sobre: «{stripMarkdown(selection)}»</span> : usesWholePage ? "Sobre toda la página." : undefined}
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
      {loading ? <Skeleton shape="rows" count={4} label="La IA está escribiendo" /> : (
        // Se ve como quedará en la página. Las imágenes que invente la IA no se cargan.
        <div className="rounded-control px-4 py-3" style={{ backgroundColor: theme.bg, color: theme.text }}>
          <KbMarkdown content={result} theme={themeId} allowImages={false} />
        </div>
      )}
    </KbDialog>
  );
}
