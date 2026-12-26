"use client";
import { ActionCard, type ActionCardData } from "@/src/components/ai/ActionCard";
import { parseActionJson } from "@/src/lib/action-json";

/** Un bloque ```action de la IA: tarjeta lista, «preparando» mientras escribe, o un aviso claro. Nunca se enseña el JSON. */
export function ActionBlock({ raw, streaming }: { raw: string; streaming?: boolean }) {
  const parsed = parseActionJson(raw);
  // Una tabla ya completa se lee sin esperar al resto; lo que crea o cambia algo sí espera a que termine la respuesta.
  if (parsed && (!streaming || parsed.type === "query_result")) return <ActionCard action={parsed as unknown as ActionCardData} />;
  return (
    <div className="my-2 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm text-text-secondary-strong" role={streaming ? undefined : "status"}>
      {streaming ? "Preparando la acción…" : "No pude preparar esta acción. Pídemelo de nuevo, por favor."}
    </div>
  );
}
