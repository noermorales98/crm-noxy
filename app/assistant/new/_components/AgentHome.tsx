"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import ChatInput from "@/app/assistant/[id]/_components/ChatInput";
import { AgentFace } from "@/src/components/ai/AgentFace";
import { AGENTS } from "@/src/lib/ai-agents";
import { featuredTemplates } from "@/src/lib/assistant-templates";
import { firstName } from "./assistant-new-copy";
import styles from "../../[id]/assistant-chat.module.css";

/**
 * Pantalla de un chat nuevo. Primero la caja: se puede preguntar sin elegir a nadie. Debajo, cuatro peticiones que se
 * envían al tocarlas y «Tu equipo», con las figuritas de los agentes; tocar una abre su chat (?agente=…), así el botón
 * de atrás del navegador vuelve aquí.
 */
export default function AgentHome({ corner, onSend, busy }: { corner?: React.ReactNode; onSend: (content: string, title?: string) => void; busy: boolean }) {
  const { data: session } = useSession();
  const name = firstName(session?.user?.name);
  const featured = session ? featuredTemplates({ role: session.role, permissions: session.permissions }) : [];
  return (
    <main className={`${styles.experience} ${styles.home}`}>
      {corner}
      <div className={styles.homeColumn}>
        <h1 className="text-balance pr-12 text-2xl font-semibold tracking-tight text-text-primary sm:pr-0">{name ? `¿En qué te ayudo, ${name}?` : "¿En qué te ayudo?"}</h1>
        <div className="mt-4">
          <ChatInput inline busy={busy} onSend={onSend} placeholder="Pregunta por tus ventas, tareas, citas, cobros…" />
        </div>
        {/* El hueco se reserva mientras se sabe qué puede ver la persona, para que el equipo no salte. */}
        <ul aria-label="Peticiones rápidas" className="mt-3 grid min-h-[13rem] gap-2 sm:min-h-[8.5rem] sm:grid-cols-2">
          {featured.map((t) => (
            <li key={t.id}>
              <button type="button" disabled={busy} onClick={() => onSend(t.prompt, t.title)} className="crm-press group flex h-full w-full items-center gap-3 rounded-surface border border-line bg-surface-elevated px-4 py-2.5 text-left transition-colors hover:bg-nav-hover disabled:opacity-60">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-text-primary">{t.title}</span>
                  <span className="block text-xs text-text-secondary-strong">{t.hint}</span>
                </span>
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary-strong" />
              </button>
            </li>
          ))}
        </ul>
        <section aria-labelledby="equipo" className="mt-7">
          <h2 id="equipo" className="text-base font-semibold text-text-primary">Tu equipo</h2>
          <p className="mt-0.5 text-sm text-pretty text-text-secondary-strong">Habla con quien lleva cada área: responde solo con lo de la suya.</p>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {AGENTS.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/assistant/new?agente=${a.id}`}
                  title={a.descripcion}
                  className="agent-hover agent-blink flex h-full flex-col items-center gap-1.5 rounded-surface border border-line bg-surface-elevated px-1 py-3 text-center outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <AgentFace shape={a.figura} className="size-12 sm:size-14" />
                  <span>
                    <span className="block text-sm font-semibold text-text-primary">{a.nombre}</span>
                    <span className="block text-xs text-text-secondary-strong">{a.tarea}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
