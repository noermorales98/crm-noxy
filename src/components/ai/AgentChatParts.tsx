"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { SECTION_LABEL, thinkingPhrases, type Agent } from "@/src/lib/ai-agents";
import { announceNewChat } from "@/src/lib/new-chat-view";
import { AgentFace } from "./AgentFace";

/** «‹ Equipo / Sunny · Agenda» y, a la derecha, «Nueva conversación». */
export function AgentChatBar({ agent, canRestart, title }: { agent: Agent; canRestart: boolean; title?: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <h1 className="sr-only">{title || `Chat con ${agent.nombre}`}</h1>
      <nav aria-label="Ruta" className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        <Link
          href="/assistant/new"
          aria-label="Volver a todo el equipo"
          className="-ml-2 flex size-11 lg:size-10 shrink-0 items-center justify-center rounded-full text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <Link href="/assistant/new" className="-ml-1.5 shrink-0 font-semibold text-text-secondary-strong underline-offset-4 hover:text-text-primary hover:underline">
          Equipo
        </Link>
        <span className="shrink-0 text-text-secondary" aria-hidden>
          /
        </span>
        <AgentFace shape={agent.figura} className="size-8" />
        <span className="truncate font-semibold text-text-primary" aria-current="page">
          {agent.nombre} <span className="font-normal text-text-secondary-strong">· {agent.tarea}</span>
        </span>
      </nav>
      {canRestart && (
        <Link
          href={`/assistant/new?agente=${agent.id}`}
          onClick={announceNewChat}
          className="flex min-h-11 lg:min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-semibold text-text-primary outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus"
        >
          <Plus size={16} aria-hidden />
          <span className="max-sm:sr-only">Nueva conversación</span>
        </Link>
      )}
    </div>
  );
}

/** El saludo del agente en un chat vacío: quién es, qué ve y sus preguntas de ejemplo (al tocarlas se envían). */
export function AgentGreeting({ agent, name, onAsk, disabled, compact = false }: { agent: Agent; name?: string | null; onAsk: (q: string) => void; disabled: boolean; compact?: boolean }) {
  const first = name?.trim().split(/\s+/)[0];
  return (
    <div className={`flex flex-col gap-6 ${compact ? "" : "py-6 md:py-10"}`}>
      <div className="flex flex-col items-center text-center">
        <AgentFace shape={agent.figura} className={`agent-blink ${compact ? "size-12" : "size-16"}`} />
        <h2 className={`mt-3 font-semibold tracking-tight text-text-primary ${compact ? "text-lg" : "text-2xl"}`}>
          Hola{first ? `, ${first}` : ""}. Soy {agent.nombre}.
        </h2>
        <p className="mt-1 max-w-md text-pretty text-sm text-text-secondary-strong">{agent.descripcion}</p>
        <p className="mt-2 text-xs text-text-secondary">Puedo ver: {agent.secciones.map((s) => SECTION_LABEL[s]).join(", ")}.</p>
      </div>
      <section aria-label="Preguntas de ejemplo" className="flex flex-wrap justify-center gap-2">
        {agent.ejemplos.map((q) => (
          <button
            key={q}
            type="button"
            disabled={disabled}
            onClick={() => onAsk(q)}
            className="min-h-11 rounded-full bg-surface-elevated px-4 py-2 text-sm font-semibold text-text-primary shadow-[inset_0_0_0_1px_rgb(11_11_24/0.08)] outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60"
          >
            {q}
          </button>
        ))}
      </section>
    </div>
  );
}

const EACH_PHRASE_MS = 2600;

/**
 * Mientras la IA contesta: la carita con cara de pensar (se mece y mira de un lado a otro), tres puntos que rebotan y
 * una frase que cambia cada pocos segundos, primero las de su área y luego «ya casi». Al lector de pantalla se le dice
 * una sola vez que está pensando.
 */
export function AgentThinking({ agent }: { agent: Agent }) {
  const [step, setStep] = useState(0);
  const phrases = thinkingPhrases(agent);
  useEffect(() => {
    const t = setInterval(() => setStep((n) => n + 1), EACH_PHRASE_MS);
    return () => clearInterval(t);
  }, []);
  const i = Math.min(step, phrases.length - 1);
  return (
    <div role="status" className="mb-5 flex items-center gap-3">
      <AgentFace shape={agent.figura} thinking className="size-10" />
      <span className="sr-only">{agent.nombre} está pensando, espera un momento.</span>
      <span aria-hidden className="flex min-h-11 items-center gap-2.5 rounded-[20px] bg-surface-elevated px-4 py-2 shadow-[inset_0_0_0_1px_rgb(11_11_24/0.06)]">
        <span className="flex items-center gap-1">
          <span className="agent-dot size-1.5 rounded-full bg-text-primary/70" />
          <span className="agent-dot size-1.5 rounded-full bg-text-primary/70 [animation-delay:150ms]" />
          <span className="agent-dot size-1.5 rounded-full bg-text-primary/70 [animation-delay:300ms]" />
        </span>
        <span key={i} className="agent-phrase text-[0.9375rem] text-text-secondary-strong">
          {phrases[i]}
        </span>
      </span>
    </div>
  );
}
