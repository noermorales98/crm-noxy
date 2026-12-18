"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import SkillMenu from "@/src/components/ai/SkillMenu";
import { AgentFace } from "@/src/components/ai/AgentFace";
import { AGENTS, agentById, type AgentId } from "@/src/lib/ai-agents";
import AnimatedSendButton from "./AnimatedSendButton";
import { pickAssistantGreeting } from "./assistant-new-copy";

interface AgentHomeProps {
  /** Esquina superior derecha (ajustes del asistente). */
  corner?: React.ReactNode;
  onSend: (content: string) => void;
  disabled: boolean;
  /** Agente del equipo con el que se habla (null = asistente general). */
  agent: AgentId | null;
  onAgentChange: (id: AgentId | null) => void;
}

/**
 * Pantalla de un chat nuevo: el equipo de agentes. Cada tarjeta es un agente con su área; al elegir uno salen sus
 * preguntas de ejemplo y lo que se escribe abajo va con él. Sin elegir, contesta el asistente general.
 */
export default function AgentHome({ corner, onSend, disabled, agent, onAgentChange }: AgentHomeProps) {
  const { data: session, status } = useSession();
  const [greeting, setGreeting] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const greetingPicked = useRef(false);
  const active = agentById(agent);

  useEffect(() => {
    if (status === "loading" || greetingPicked.current) return;
    greetingPicked.current = true;
    // El saludo depende de la hora y del azar: se sortea ya montado para no desajustar el HTML del servidor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGreeting(pickAssistantGreeting(session?.user?.name, new Date()));
  }, [session?.user?.name, status]);

  useEffect(() => {
    const t = textareaRef.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight, 144)}px`;
  }, [value]);

  const submit = (text = value) => {
    const content = text.trim();
    if (!content || disabled) return;
    onSend(content);
    setValue("");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    submit();
  };

  return (
    <main className="relative flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-surface-app px-4 py-8 sm:px-8">
      {corner}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-8">
        <header className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl" aria-label={greeting ?? undefined}>
            {greeting ?? "\u00a0"}
          </h1>
          <p className="mt-2 text-sm text-text-secondary-strong">Elige con quién quieres trabajar. Cada agente se encarga de un área de tu CRM.</p>
        </header>

        <div role="radiogroup" aria-label="Agentes del equipo" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {AGENTS.map((a) => {
            const chosen = agent === a.id;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={chosen}
                disabled={disabled}
                onClick={() => {
                  onAgentChange(chosen ? null : a.id);
                  textareaRef.current?.focus();
                }}
                className={`flex min-h-11 flex-col items-center gap-2 rounded-surface border px-3 py-5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 motion-reduce:transition-none ${
                  chosen ? "border-action-primary bg-nav-active" : "border-line bg-surface-elevated hover:bg-nav-hover"
                }`}
              >
                <AgentFace shape={a.figura} className="size-16 sm:size-20" happy={chosen} />
                <span>
                  <span className="block text-base font-semibold text-text-primary">{a.nombre}</span>
                  <span className="block text-sm font-medium text-action-primary">{a.tarea}</span>
                </span>
                <span className="hidden text-xs leading-snug text-text-secondary-strong sm:block">{a.descripcion}</span>
              </button>
            );
          })}
        </div>

        <section aria-label="Escribe tu mensaje" className="mx-auto flex w-full max-w-2xl flex-col gap-3">
          {active && (
            <ul className="flex flex-wrap justify-center gap-2" aria-label={`Preguntas de ejemplo para ${active.nombre}`}>
              {active.ejemplos.map((ej) => (
                <li key={ej}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => submit(ej)}
                    className="min-h-11 rounded-full border border-line bg-surface-elevated px-4 text-sm text-text-primary transition-colors hover:bg-nav-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 lg:min-h-9"
                  >
                    {ej}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="relative">
            <SkillMenu value={value} onPick={(command) => { setValue(`/${command} `); textareaRef.current?.focus(); }} />
            <div className="flex items-end gap-2 rounded-surface border border-line bg-surface-elevated p-2 shadow-[0_1px_2px_rgb(0_0_0/0.05)] focus-within:border-action-primary">
              <label htmlFor="assistant-new-prompt" className="sr-only">
                Escribe una pregunta o una tarea para el asistente
              </label>
              <textarea
                ref={textareaRef}
                id="assistant-new-prompt"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={onKeyDown}
                disabled={disabled}
                rows={1}
                placeholder={active ? `Pregúntale a ${active.nombre} sobre ${active.tarea.toLowerCase()}…` : "Pregúntale a tu CRM o pídele que haga algo por ti…"}
                aria-describedby="assistant-new-prompt-hint"
                className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-text-primary outline-none placeholder:text-text-placeholder"
              />
              <AnimatedSendButton disabled={disabled || !value.trim()} onClick={() => submit()} />
            </div>
            <p id="assistant-new-prompt-hint" className="mt-2 text-center text-xs text-text-secondary">
              Enter para enviar, Shift + Enter para una nueva línea. Escribe / para ver las habilidades.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
