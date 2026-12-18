"use client";

import { AGENTS, type AgentId } from "@/src/lib/ai-agents";
import { AgentFace } from "./AgentFace";

/**
 * «Tu equipo»: los 6 agentes del asistente como tarjetas para elegir con quién hablar. Tocar el agente activo lo
 * quita y vuelve al asistente general. Es un grupo de radios: se navega con el teclado.
 */
export default function AgentTeam({ value, onChange, disabled = false }: { value: AgentId | null; onChange: (id: AgentId | null) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Agentes del equipo" className="grid w-full grid-cols-3 gap-2 sm:grid-cols-6">
      {AGENTS.map((a) => {
        const chosen = value === a.id;
        return (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={chosen}
            disabled={disabled}
            title={a.descripcion}
            onClick={() => onChange(chosen ? null : a.id)}
            className={`group flex min-h-11 flex-col items-center gap-1.5 rounded-surface border px-1.5 py-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 motion-reduce:transition-none ${
              chosen ? "border-action-primary bg-nav-active" : "border-line bg-surface-elevated hover:bg-nav-hover"
            }`}
          >
            <AgentFace shape={a.figura} className="size-11" happy={chosen} />
            <span className="block text-sm font-semibold leading-tight text-text-primary">{a.nombre}</span>
            <span className="block text-xs leading-tight text-text-secondary-strong">{a.tarea}</span>
          </button>
        );
      })}
    </div>
  );
}
