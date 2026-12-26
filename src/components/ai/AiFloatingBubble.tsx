"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Send, Square } from "lucide-react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { useAi } from "@/src/hooks/useAi";
import { AGENTS, agentById, agentForPath, type Agent, type AgentId } from "@/src/lib/ai-agents";
import MessageBubble, { type AnswerNote } from "@/app/assistant/[id]/_components/MessageBubble";
import { createAnswerReader, isSoftProblem, PROBLEM, requestProblem } from "@/src/lib/assistant-answer";
import { AgentFace, AgentFaceDrawing, AGENT_COLOR } from "./AgentFace";
import { AgentGreeting, AgentThinking } from "./AgentChatParts";

interface BubbleMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  note?: AnswerNote;
}
/** Cada agente tiene su propia plática en el panel: cambiar de agente no borra nada. */
type Thread = { conversationId: string | null; messages: BubbleMessage[] };
const EMPTY: Thread = { conversationId: null, messages: [] };

/** Cuándo asoma el «¡Hola!» del agente de la pantalla y cuánto dura (una vez por agente y sesión). */
const HELLO_AFTER_MS = 8_000;
const HELLO_FOR_MS = 14_000;

function BubbleInput({ onSend, onStop, disabled, placeholder }: { onSend: (text: string) => void; onStop: () => void; disabled: boolean; placeholder: string }) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.style.height = "auto";
      ref.current.style.height = `${Math.min(ref.current.scrollHeight, 100)}px`;
    }
  }, [value]);

  const submit = () => {
    const t = value.trim();
    if (!t || disabled) return;
    onSend(t);
    setValue("");
  };

  return (
    <div className="border-t border-line p-3">
      <div className="flex items-center gap-2 rounded-[28px] bg-surface-elevated p-1.5 pl-4 shadow-[inset_0_0_0_1px_rgb(11_11_24/0.1)]">
        <label className="sr-only" htmlFor="agent-bubble-input">
          {placeholder}
        </label>
        <textarea
          id="agent-bubble-input"
          ref={ref}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          disabled={disabled}
          placeholder={placeholder}
          rows={1}
          className="max-h-[100px] min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent py-2 text-sm leading-relaxed text-text-primary shadow-none outline-none placeholder:text-text-secondary disabled:opacity-60"
        />
        {disabled ? (
          <button type="button" onClick={onStop} aria-label="Detener respuesta" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-obsidian text-white transition-colors hover:bg-brand-obsidian/85">
            <Square size={12} fill="currentColor" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!value.trim()}
            aria-label="Enviar pregunta"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-obsidian text-white transition-colors hover:bg-brand-obsidian/85 disabled:opacity-30"
          >
            <Send size={15} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * La burbuja flotante, como el Futi flotante de English On: en cada pantalla sale el agente de esa área (Sunny en Citas,
 * Luna en Pipeline…) y abre su plática en un panel sin salir de la pantalla. En el panel se cambia de agente con sus
 * caritas. Su cara sigue al cursor y, una vez por sesión, asoma un «¡Hola!» de lo que hace.
 */
export function AiFloatingBubble() {
  const { isOpen, pageContext, pendingPrompt, consumePrompt, toggle, close } = useAi();
  const pathname = usePathname();
  const { data: session } = useSession();
  const screenAgent = agentForPath(pathname);
  // El agente elegido en el panel vale mientras se siga en esa pantalla; al navegar vuelve el de la pantalla.
  const [picked, setPicked] = useState<{ at: string; id: AgentId } | null>(null);
  const agent: Agent = (picked?.at === pathname ? agentById(picked.id) : null) ?? screenAgent;
  const [threads, setThreads] = useState<Partial<Record<AgentId, Thread>>>({});
  const thread = threads[agent.id] ?? EMPTY;
  const [streaming, setStreaming] = useState(false);
  const [hello, setHello] = useState<AgentId | null>(null);
  const [say, setSay] = useState(false);
  const streamingIdRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const overHello = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [thread.messages]);

  // Escape cierra el panel.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  // La mirada sigue al cursor: variables CSS escritas directo, una vez por cuadro, sin volver a pintar React.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const b = buttonRef.current;
        if (!b) return;
        const r = b.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const len = Math.hypot(dx, dy) || 1;
        const pull = Math.min(1, len / 260);
        b.style.setProperty("--mx", ((dx / len) * pull).toFixed(3));
        b.style.setProperty("--my", ((dy / len) * pull).toFixed(3));
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  // El «¡Hola!» del agente de la pantalla: una sola vez por agente y persona (se recuerda en el navegador), nunca con el panel abierto.
  useEffect(() => {
    if (isOpen) return;
    const key = `agent-hello-${screenAgent.id}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      return;
    }
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const t = setTimeout(() => {
      if (document.hidden) return;
      try {
        localStorage.setItem(key, "1");
      } catch {}
      setHello(screenAgent.id);
      setSay(true);
      quiet = setTimeout(() => setSay(false), 900);
    }, HELLO_AFTER_MS);
    return () => {
      clearTimeout(t);
      clearTimeout(quiet);
    };
  }, [screenAgent.id, isOpen]);

  // Se va sola, salvo mientras el cursor o el foco están en ella.
  useEffect(() => {
    if (!hello) return;
    const t = setInterval(() => {
      if (!overHello.current) setHello(null);
    }, HELLO_FOR_MS);
    return () => clearInterval(t);
  }, [hello]);

  const closeHello = useCallback(() => {
    overHello.current = false;
    setHello(null);
  }, []);

  const updateThread = (id: AgentId, fn: (t: Thread) => Thread) => setThreads((all) => ({ ...all, [id]: fn(all[id] ?? EMPTY) }));

  const handleStop = () => abortControllerRef.current?.abort();

  const handleSend = async (content: string) => {
    if (streaming) return;
    const a = agent;
    let convId = (threads[a.id] ?? EMPTY).conversationId;
    if (!convId) {
      const res = await fetch("/api/assistant/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      if (!res.ok) return;
      convId = ((await res.json()) as { id: string }).id;
      // El historial del sidebar y la pantalla completa muestran la figura de este agente.
      try {
        localStorage.setItem(`assistant-agent-${convId}`, a.id);
      } catch {}
      const created = convId;
      updateThread(a.id, (t) => ({ ...t, conversationId: created }));
    }

    const assistantId = crypto.randomUUID();
    streamingIdRef.current = assistantId;
    updateThread(a.id, (t) => ({
      ...t,
      messages: [...t.messages, { id: crypto.randomUUID(), role: "user", content }, { id: assistantId, role: "assistant", content: "" }],
    }));
    setStreaming(true);
    const setReply = (fn: (m: BubbleMessage) => BubbleMessage) =>
      updateThread(a.id, (t) => ({ ...t, messages: t.messages.map((m) => (m.id === assistantId ? fn(m) : m)) }));

    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convId, content, agent: a.id, pageContext: pageContext ?? undefined }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        setReply((m) => ({ ...m, note: { text: requestProblem(res.status) } }));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const answer = createAnswerReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const { text } = answer.push(decoder.decode(value, { stream: true }));
          if (text) setReply((m) => ({ ...m, content: m.content + text }));
        }
        const problem = answer.problem() ?? (answer.done() ? null : PROBLEM.cut);
        if (problem) setReply((m) => ({ ...m, note: { text: problem, soft: isSoftProblem(problem) } }));
      } catch (err: unknown) {
        if ((err as Error)?.name !== "AbortError") throw err;
        setReply((m) => ({ ...m, note: { text: PROBLEM.stopped } }));
      } finally {
        reader.releaseLock();
      }
      window.dispatchEvent(new CustomEvent("assistant:conversations-changed"));
    } catch (err: unknown) {
      if ((err as Error)?.name !== "AbortError") setReply((m) => ({ ...m, note: { text: m.content ? PROBLEM.cut : requestProblem() } }));
      else setReply((m) => ({ ...m, note: { text: PROBLEM.stopped } }));
    } finally {
      abortControllerRef.current = null;
      setStreaming(false);
      streamingIdRef.current = null;
    }
  };

  // «Preguntarle a la IA» deja una pregunta pendiente: se envía sola en cuanto el panel está abierto y libre.
  const sendRef = useRef<(content: string) => void>(() => {});
  sendRef.current = handleSend;
  useEffect(() => {
    if (!isOpen || !pendingPrompt || streaming) return;
    const prompt = consumePrompt();
    if (prompt) sendRef.current(prompt);
  }, [isOpen, pendingPrompt, streaming, consumePrompt]);

  // En el detalle de una cita la burbuja no tapa la columna «Siguientes pasos»: el panel se abre desde «Preguntar a la IA».
  const docked = /^\/appointments\/[^/]+$/.test(pathname ?? "") && !isOpen;
  const helloAgent = hello && !isOpen && !docked ? agentById(hello) : null;
  const panelVars = { "--chat-bubble": AGENT_COLOR[agent.figura], "--chat-bubble-text": "#0B0B18" } as React.CSSProperties;

  return (
    <div className="hidden lg:contents">
      {isOpen && (
        <aside
          id="agent-panel"
          aria-label={`${agent.nombre}, agente de ${agent.tarea}`}
          style={panelVars}
          className="fixed right-6 bottom-28 z-50 flex h-[min(42rem,calc(100dvh-9rem))] w-[26rem] flex-col overflow-hidden rounded-[28px] bg-surface-app shadow-[0_8px_8px_rgb(11_11_24/0.10)] ring-1 ring-black/[0.08]"
        >
          <header className="border-b border-line px-4 pt-2 pb-1">
            <div className="flex items-center gap-2">
              <AgentFace shape={agent.figura} className="size-10" />
              <h2 className="min-w-0 flex-1 leading-tight">
                <span className="block text-lg font-semibold text-text-primary">{agent.nombre}</span>
                <span className="block text-sm text-text-secondary-strong">{agent.tarea}</span>
              </h2>
              <Link
                href={thread.conversationId ? `/assistant/${thread.conversationId}` : `/assistant/new?agente=${agent.id}`}
                onClick={close}
                aria-label={`Abrir a ${agent.nombre} en pantalla completa`}
                title="Pantalla completa"
                className="grid size-11 lg:size-10 place-items-center rounded-full text-text-secondary-strong transition-colors hover:bg-nav-hover hover:text-text-primary"
              >
                <HugeiconsIcon icon={ArrowUpRight01Icon} size={18} aria-hidden />
              </Link>
              <button type="button" onClick={close} aria-label="Cerrar" className="grid size-11 lg:size-10 place-items-center rounded-full text-text-secondary-strong transition-colors hover:bg-nav-hover hover:text-text-primary">
                <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
              </button>
            </div>
            <div className="-mx-1 mt-1 flex items-center gap-0.5 overflow-x-auto" role="group" aria-label="Cambiar de agente">
              {AGENTS.map((a) => {
                const on = a.id === agent.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Hablar con ${a.nombre} (${a.tarea})`}
                    title={`${a.nombre} · ${a.tarea}`}
                    disabled={streaming && !on}
                    onClick={() => setPicked({ at: pathname, id: a.id })}
                    className={`agent-hover grid size-11 lg:size-10 shrink-0 place-items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 ${on ? "bg-nav-active" : "hover:bg-nav-hover"}`}
                  >
                    <AgentFace shape={a.figura} className="size-8" happy={on} />
                  </button>
                );
              })}
            </div>
          </header>

          {pageContext !== null && (
            <p className="border-b border-line px-4 py-1.5 text-xs text-text-secondary-strong">
              Contexto: <span className="font-medium text-text-primary">{pageContext.label}</span>
            </p>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4" aria-live="polite">
            {thread.messages.length === 0 ? (
              <AgentGreeting key={agent.id} agent={agent} name={session?.user?.name} onAsk={handleSend} disabled={streaming} compact />
            ) : (
              <>
                {thread.messages.map((m) =>
                  m.role === "assistant" && !m.content && streaming && m.id === streamingIdRef.current ? (
                    <AgentThinking key={m.id} agent={agent} />
                  ) : (
                    <MessageBubble
                      key={m.id}
                      presentation="soft-card"
                      role={m.role}
                      content={m.content}
                      fresh
                      note={m.note}
                      waiting={{ connected: true }}
                      chatId={thread.conversationId ?? undefined}
                      streaming={streaming && m.id === streamingIdRef.current}
                      avatar={m.role === "assistant" ? <AgentFace shape={agent.figura} className="size-8" /> : undefined}
                    />
                  ),
                )}
                <div ref={bottomRef} />
              </>
            )}
          </div>

          <BubbleInput onSend={handleSend} onStop={handleStop} disabled={streaming} placeholder={`Pregúntale a ${agent.nombre}…`} />
        </aside>
      )}

      <div aria-live="polite" className="contents">
        {helloAgent && (
          <div
            className="agent-bubble-in fixed right-[6.75rem] bottom-7 z-40 w-[19rem] rounded-[22px] rounded-br-[6px] bg-surface-elevated p-3.5 shadow-[0_8px_8px_rgb(11_11_24/0.10)] ring-1 ring-black/[0.08]"
            onPointerEnter={() => (overHello.current = true)}
            onPointerLeave={() => (overHello.current = false)}
            onFocus={() => (overHello.current = true)}
            onBlur={() => (overHello.current = false)}
          >
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-sm leading-snug text-text-primary">
                <span className="mb-0.5 block text-xs font-semibold text-text-secondary-strong">
                  Asistente · {helloAgent.tarea}
                </span>
                <strong className="block">¡Hola! Soy {helloAgent.nombre}.</strong>
                {helloAgent.descripcion} Tócame cuando necesites algo.
              </p>
              <button type="button" onClick={closeHello} aria-label={`Cerrar el saludo de ${helloAgent.nombre}`} className="-mt-1 -mr-1 grid size-11 lg:size-10 shrink-0 place-items-center rounded-full text-text-secondary-strong hover:bg-nav-hover">
                <HugeiconsIcon icon={Cancel01Icon} size={15} aria-hidden />
              </button>
            </div>
          </div>
        )}
      </div>

      {!docked && (
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          closeHello();
          toggle();
        }}
        aria-label={isOpen ? "Cerrar asistente" : `Asistente: abrir a ${agent.nombre} (${agent.tarea})`}
        aria-expanded={isOpen}
        aria-controls="agent-panel"
        title={isOpen ? "Cerrar asistente" : undefined}
        data-agent-happy={isOpen || helloAgent ? "" : undefined}
        data-agent-say={say ? "" : undefined}
        className="group/face agent-hover agent-blink fixed right-6 bottom-6 z-50 grid size-[4.25rem] place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
      >
        <span className="agent-face-wrap absolute inset-1 overflow-hidden rounded-full bg-white shadow-[0_2px_8px_-2px_rgb(11_11_24/0.18),inset_0_0_0_1px_rgb(11_11_24/0.08)]">
          <AgentFaceDrawing shape={agent.figura} />
        </span>
        {/* La cara sola no dice qué es: al acercarse o enfocarla sale su nombre. */}
        {!isOpen && !helloAgent && (
          <span aria-hidden="true" className="pointer-events-none absolute right-full top-1/2 mr-2 -translate-y-1/2 whitespace-nowrap rounded-control border border-line bg-surface-elevated px-3 py-1.5 text-left text-sm font-semibold text-text-primary opacity-0 shadow-overlay transition-opacity duration-150 group-hover/face:opacity-100 group-focus-visible/face:opacity-100 motion-reduce:transition-none">
            Asistente <span className="font-normal text-text-secondary-strong">· {agent.nombre}</span>
          </span>
        )}
        {isOpen && (
          <span className="absolute -top-0.5 -right-0.5 grid size-6 place-items-center rounded-full bg-brand-obsidian text-white ring-2 ring-surface-app" aria-hidden>
            <HugeiconsIcon icon={Cancel01Icon} size={13} />
          </span>
        )}
      </button>
      )}
    </div>
  );
}
