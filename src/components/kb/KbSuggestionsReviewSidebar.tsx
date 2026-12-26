"use client";

import { useState, useEffect, useCallback, type RefObject } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import type { KbSuggestion, KbSuggestionType } from "@prisma/client";
import KbSuggestionAnchors from "@/src/components/kb/KbSuggestionAnchors";
import { Button, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { kbRequest } from "@/src/lib/kb-client";
import { kbTimeAgo } from "@/src/lib/kb-time";

const TYPE_LABELS: Record<KbSuggestionType, string> = {
  COMMENT: "Nota",
  REPLACE: "Propone cambiar",
  DELETE: "Propone quitar",
  INSERT: "Propone añadir",
};

type ReviewSuggestion = Pick<KbSuggestion, "id" | "authorName" | "type" | "startOffset" | "endOffset" | "selectedText" | "suggestedText" | "comment" | "status" | "createdAt">;

type Props = {
  pageId: string;
  onClose: () => void;
  accentColor: string;
  markdownContent: string;
  proseContainerRef: RefObject<HTMLElement | null>;
  /** Guarda lo que falte: aceptar cambia el texto del servidor. Devuelve si quedó guardado. */
  onBeforeAccept: () => Promise<boolean>;
  onContentPatched: (content: string) => void;
  onPendingCountChange: (count: number) => void;
};

/** Sugerencias pendientes: columna propia en escritorio (no tapa el texto) y hoja inferior en el teléfono. */
export default function KbSuggestionsReviewSidebar({ pageId, onClose, accentColor, markdownContent, proseContainerRef, onBeforeAccept, onContentPatched, onPendingCountChange }: Props) {
  const { addToast } = useToast();
  const [suggestions, setSuggestions] = useState<ReviewSuggestion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [missingIds, setMissingIds] = useState<Set<string>>(new Set());
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await kbRequest<ReviewSuggestion[]>(`/api/kb/${pageId}/suggestions`, "No se pudieron leer las sugerencias");
    setFailed(!result.ok);
    if (!result.ok) return;
    const pending = result.data.filter((item) => item.status === "PENDING");
    setSuggestions(pending);
    onPendingCountChange(pending.length);
    setActiveId((prev) => (prev && pending.some((item) => item.id === prev) ? prev : pending[0]?.id ?? null));
  }, [pageId, onPendingCountChange]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load]);

  const resolve = async (suggestion: ReviewSuggestion, action: "accept" | "reject") => {
    setResolvingId(suggestion.id);
    if (action === "accept" && !(await onBeforeAccept())) {
      setResolvingId(null);
      addToast("Antes de aceptar hay que guardar la página", "error");
      return;
    }
    const result = await kbRequest<{ content?: string }>(`/api/kb/${pageId}/suggestions/${suggestion.id}`, action === "accept" ? "No se aplicó la sugerencia" : "No se rechazó la sugerencia", { method: "PATCH", body: { action } });
    setResolvingId(null);
    if (!result.ok) {
      const reason = (result.body as { error?: string } | null | undefined)?.error;
      addToast(reason && (result.status === 409 || result.status === 400) ? reason : result.error, "error");
      if (result.status === 400) await load();
      return;
    }
    if (typeof result.data.content === "string") onContentPatched(result.data.content);
    addToast(action === "accept" ? (suggestion.type === "COMMENT" ? "Nota resuelta" : "Cambio aplicado al texto") : "Sugerencia rechazada", "success");
    await load();
  };

  const onAnchorsChange = useCallback((result: { missingIds: Set<string> }) => setMissingIds(result.missingIds), []);

  return (
    <>
      {suggestions && suggestions.length > 0 && (
        <KbSuggestionAnchors
          suggestions={suggestions}
          activeSuggestionId={activeId}
          onSelect={setActiveId}
          proseContainerRef={proseContainerRef}
          markdownContent={markdownContent}
          onAnchorsChange={onAnchorsChange}
        />
      )}
      <aside
        data-kb-review
        aria-label="Sugerencias pendientes"
        className="flex min-h-0 shrink-0 flex-col border-line bg-surface-elevated text-text-primary max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[60] max-lg:h-[50dvh] max-lg:rounded-t-2xl max-lg:border-t lg:w-80 lg:border-l xl:w-96"
        style={{ ["--comment-accent" as string]: accentColor }}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line py-2 pl-4 pr-2">
          <h2 className="text-base font-semibold">
            Sugerencias {suggestions && suggestions.length > 0 && <span className="font-normal tabular-nums text-text-secondary">{suggestions.length}</span>}
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar sugerencias" className="flex size-11 items-center justify-center rounded-full text-text-secondary outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus lg:size-10">
            <HugeiconsIcon icon={Cancel01Icon} size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          {failed ? (
            <ErrorState title="No se pudieron leer las sugerencias" onRetry={() => void load()} />
          ) : !suggestions ? (
            <Skeleton shape="rows" count={3} label="Cargando sugerencias" />
          ) : suggestions.length === 0 ? (
            <EmptyState title="Todo revisado" body="Las sugerencias de quien abra el enlace como comentarista aparecerán aquí." />
          ) : (
            <ul className="flex flex-col gap-3">
              {suggestions.map((item) => (
                <li key={item.id} className={`kb-comment-card rounded-control border p-3 text-sm ${activeId === item.id ? "is-active" : "border-line"}`}>
                  <button type="button" aria-pressed={activeId === item.id} onClick={() => setActiveId(item.id)} className="block w-full rounded-[6px] text-left outline-none focus-visible:ring-2 focus-visible:ring-focus">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-medium">{item.authorName}</span>
                      <span className="text-xs text-text-secondary-strong">{TYPE_LABELS[item.type]} · {kbTimeAgo(item.createdAt)}</span>
                    </span>
                    <span className="mt-1.5 line-clamp-3 block text-text-secondary-strong">{item.selectedText ? `«${item.selectedText}»` : "Sobre toda la página"}</span>
                    {item.suggestedText && item.type !== "COMMENT" && <span className="mt-1 block font-medium text-success">{item.suggestedText}</span>}
                    {item.comment && <span className="mt-1.5 block">{item.comment}</span>}
                    {missingIds.has(item.id) && item.selectedText && <span className="mt-1.5 block text-xs font-medium text-warning">Ese texto ya no está en la página.</span>}
                  </button>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" loading={resolvingId === item.id} disabled={resolvingId !== null} onClick={() => void resolve(item, "accept")}>
                      {item.type === "COMMENT" ? "Resolver" : "Aplicar"}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={resolvingId !== null} onClick={() => void resolve(item, "reject")}>Rechazar</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
