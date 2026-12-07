"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { AiChat02Icon, AiMagicIcon } from "@hugeicons/core-free-icons";
import type { AiReport } from "@/src/lib/video-ai";

/** Resumen para el cliente e ideas: primero las reglas del CRM; con un clic, la IA lo reescribe; y se puede seguir en el asistente. */
export function AiCard({ ai, fallback, busy, error, onGenerate, onAskAssistant, disabled }: {
  ai: AiReport | null; fallback: AiReport; busy: boolean; error: string | null;
  onGenerate: () => void; onAskAssistant: () => void; disabled?: boolean;
}) {
  const shown = ai ?? fallback;
  return (
    <section aria-label="Resumen e ideas" className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-full bg-highlight text-brand-obsidian"><HugeiconsIcon icon={AiMagicIcon} size={15} /></span>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Resumen para el cliente e ideas</h3>
            <p className="text-xs text-text-secondary">{ai ? "Escrito por la IA con tus cifras. Revísalo antes de enviarlo." : "Sacado de tus cifras. La IA puede redactarlo mejor y proponer ideas."}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onAskAssistant} disabled={disabled} className="crm-press inline-flex h-9 items-center gap-1.5 rounded-control border border-line px-3 text-xs font-semibold text-text-primary hover:bg-surface-sidebar disabled:opacity-50"><HugeiconsIcon icon={AiChat02Icon} size={14} />Seguir en el asistente</button>
          <button type="button" onClick={onGenerate} disabled={busy || disabled} className="crm-press inline-flex h-9 items-center gap-1.5 rounded-control bg-action-primary px-3 text-xs font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50"><HugeiconsIcon icon={AiMagicIcon} size={14} />{busy ? "Escribiendo…" : ai ? "Volver a escribir" : "Escribir con IA"}</button>
        </div>
      </header>
      <div className="grid gap-5 px-4 py-4 sm:px-5 md:grid-cols-[1.1fr_1fr]">
        <div aria-busy={busy}>
          <p className="text-xs font-semibold text-text-secondary">En pocas palabras</p>
          <p className={`mt-1 text-sm leading-relaxed text-text-primary ${busy ? "animate-pulse opacity-60" : ""}`}>{shown.summary}</p>
          {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold text-text-secondary">Ideas para el próximo periodo</p>
          {shown.ideas.length ? (
            <ol className={`mt-1.5 space-y-1.5 ${busy ? "animate-pulse opacity-60" : ""}`}>
              {shown.ideas.map((idea, i) => (
                <li key={idea} className="flex gap-2.5 text-sm text-text-primary"><span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-nav-active text-xs font-semibold text-text-primary">{i + 1}</span>{idea}</li>
              ))}
            </ol>
          ) : <p className="mt-1 text-sm text-text-secondary">Con más videos (o con la IA) aparecerán ideas concretas aquí.</p>}
        </div>
      </div>
    </section>
  );
}
