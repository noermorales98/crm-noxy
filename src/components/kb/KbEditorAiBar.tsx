"use client";

import { useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { SparklesIcon } from "@hugeicons/core-free-icons";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import KbEditorAiModal, { AI_RESULT_TITLES, type KbAiAction } from "@/src/components/kb/KbEditorAiModal";
import ModelSelector from "@/app/assistant/[id]/_components/ModelSelector";
import { useStoredAiModel } from "@/src/hooks/useStoredAiModel";
import { Button } from "@/src/components/ui";
import { kbRequest } from "@/src/lib/kb-client";
import type { KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";

export type SelectionSnapshot = { start: number; end: number; text: string };

interface Props {
  content: string;
  onReadSelection: () => SelectionSnapshot;
  onInsertAfter: (text: string, pos: number) => void;
  onSetContent: (text: string) => void;
  onUndo: () => void;
  hint: string;
  theme: KbMarkdownThemeId;
  className?: string;
}

const ACTIONS: Array<{ key: KbAiAction; label: string }> = [
  { key: "summarize", label: "Resumir" },
  { key: "improve", label: "Mejorar" },
  { key: "continue", label: "Continuar" },
];

type Request = { action: KbAiAction; base: string; selection: SelectionSnapshot };

/** Ayuda de IA al final del texto. Siempre dice sobre qué trabaja: lo elegido o la página entera. */
export default function KbEditorAiBar({ content, onReadSelection, onInsertAfter, onSetContent, onUndo, hint, theme, className = "" }: Props) {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { modelId, setModelId } = useStoredAiModel();
  const [request, setRequest] = useState<Request | null>(null);
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const runId = useRef(0);

  const run = async (action: KbAiAction) => {
    if (action !== "draft" && !content.trim()) return addToast("Escribe algo primero", "info");
    const selection = onReadSelection();
    const picked = selection.text.trim();
    // Mejorar sin elegir nada trabaja sobre todo el texto: se confirma antes, no después.
    if (action === "improve" && !picked) {
      const ok = await confirm({
        title: "Mejorar toda la página",
        description: "No has elegido texto, así que la IA trabajará sobre la página entera. Verás el resultado antes de cambiar nada.",
        confirmText: "Usar toda la página",
        variant: "info",
      });
      if (!ok) return;
    }
    const current = ++runId.current;
    setRequest({ action, base: content, selection });
    setResult("");
    setLoading(true);
    const response = await kbRequest<{ result?: string }>("/api/ai/draft-document", "La IA no respondió", {
      method: "POST",
      body: { action, content, selection: picked || undefined, prompt: action === "draft" ? prompt : undefined, modelId },
    });
    if (current !== runId.current) return;
    setLoading(false);
    const text = response.ok ? response.data.result : undefined;
    if (!text) {
      setRequest(null);
      const reason = response.ok ? undefined : (response.body as { error?: string } | null | undefined)?.error;
      addToast(reason || "La IA no respondió", "error", { label: "Reintentar", onClick: () => void run(action) });
      return;
    }
    setResult(text);
  };

  const close = () => {
    runId.current++;
    setLoading(false);
    setRequest(null);
    setResult("");
  };
  const finish = (message: string, apply: () => void) => {
    apply();
    close();
    addToast(message, "success", { label: "Deshacer", onClick: onUndo });
  };

  const picked = request ? request.selection.end > request.selection.start && request.selection.text.trim().length > 0 : false;

  const replace = () => {
    if (!request) return;
    const { base, selection } = request;
    finish("Texto reemplazado", () => onSetContent(base.slice(0, selection.start) + result + base.slice(selection.end)));
  };
  const replaceAll = async () => {
    const ok = await confirm({
      title: "Reemplazar toda la página",
      description: "El texto de la página se cambia por el de la IA. Puedes deshacerlo, y la versión anterior queda en el historial.",
      confirmText: "Reemplazar todo",
      variant: "danger",
    });
    if (ok) finish("Página reemplazada", () => onSetContent(result));
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result);
      addToast("Copiado", "success");
    } catch {
      addToast("No se copió. Selecciona el texto y cópialo a mano", "error");
    }
  };

  return (
    <section aria-label="Ayuda de IA" className={`border-y border-line bg-surface-elevated py-2.5 text-text-primary ${className}`}>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 flex items-center gap-1.5 text-sm font-semibold"><HugeiconsIcon icon={SparklesIcon} size={16} aria-hidden="true" /> IA</span>
        {ACTIONS.map(({ key, label }) => (
          <Button key={key} size="sm" variant="ghost" disabled={loading} onMouseDown={(event) => event.preventDefault()} onClick={() => { setDraftOpen(false); void run(key); }}>{label}</Button>
        ))}
        <Button size="sm" variant="ghost" disabled={loading} aria-expanded={draftOpen} onClick={() => setDraftOpen((open) => !open)}>Redactar</Button>
        <span className="ml-auto"><ModelSelector value={modelId} onChange={setModelId} disabled={loading} /></span>
      </div>
      {draftOpen && (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (prompt.trim()) void run("draft");
          }}
        >
          <input autoFocus value={prompt} onChange={(event) => setPrompt(event.target.value)} aria-label="Qué quieres redactar" placeholder="Qué quieres redactar" className="crm-input min-w-0 flex-1 basis-56" />
          <Button type="submit" disabled={!prompt.trim() || loading}>Redactar</Button>
        </form>
      )}
      <p className="mt-1 text-xs text-text-secondary">{hint}</p>

      {request && (
        <KbEditorAiModal
          title={AI_RESULT_TITLES[request.action]}
          loading={loading}
          result={result}
          selection={picked ? request.selection.text : null}
          theme={theme}
          usesWholePage={request.action !== "draft"}
          onClose={close}
          onInsert={() => finish("Añadido a la página", () => onInsertAfter(result, picked ? request.selection.end : request.base.length))}
          onReplace={picked ? replace : undefined}
          onReplaceAll={() => void replaceAll()}
          onCopy={() => void copy()}
        />
      )}
    </section>
  );
}
