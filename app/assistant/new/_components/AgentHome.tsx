"use client";

import Link from "next/link";
import { AgentFace } from "@/src/components/ai/AgentFace";
import { AGENTS } from "@/src/lib/ai-agents";

/**
 * «Tu equipo»: la pantalla de un chat nuevo, como en English On. Las figuritas de los agentes, 3 por fila, cada una con
 * su nombre, su área y una línea de qué hace. Al pasar el cursor la figura saluda y se mueve; al tocarla se abre el chat
 * de ese agente (?agente=…), así el botón de atrás del navegador vuelve al equipo.
 */
export default function AgentHome({ corner }: { corner?: React.ReactNode }) {
  return (
    <main className="relative flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-surface-app px-4 py-8 sm:px-8">
      {corner}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-start gap-6 sm:justify-center">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Tu equipo</h1>
          <p className="mt-1 text-sm text-pretty text-text-secondary-strong">Elige con quién hablar. Cada uno se encarga de un área de tu CRM y solo ve lo de su área.</p>
        </header>
        <ul className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {AGENTS.map((a) => (
            <li key={a.id}>
              <Link
                href={`/assistant/new?agente=${a.id}`}
                className="agent-hover agent-blink flex h-full flex-col items-center gap-2 rounded-[28px] bg-surface-elevated px-2 py-5 text-center shadow-[0_1px_2px_rgb(11_11_24/0.04)] outline-none transition-[background-color,transform] duration-150 hover:bg-nav-hover motion-safe:hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-focus sm:gap-3 sm:px-5 sm:py-8"
              >
                <AgentFace shape={a.figura} className="size-14 sm:size-20" />
                <span>
                  <span className="block font-semibold text-text-primary sm:text-lg">{a.nombre}</span>
                  <span className="block text-sm text-text-secondary-strong">{a.tarea}</span>
                </span>
                <span className="hidden text-sm leading-snug text-text-secondary-strong sm:block">{a.descripcion}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
