"use client";

import { createAnswerReader, PROBLEM } from "@/src/lib/assistant-answer";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";

type Message = { role: "user" | "assistant"; text: string };

/** Conversación corta con la IA sin salir del buscador. Se corta al cerrarlo; lo hablado queda en el Asistente. */
export function useAsk() {
  const [thread, setThread] = useState<Message[]>([]);
  const [asking, setAsking] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const conversation = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const ask = useCallback(async (question: string) => {
    const text = question.trim();
    if (!text) return;
    // Preguntar otra cosa corta la respuesta que venía de camino.
    abort.current?.abort();
    setAsking(true);
    setThread((prev) => [...prev.map((message) => (message.text ? message : { ...message, text: "Respuesta interrumpida." })), { role: "user", text }, { role: "assistant", text: "" }]);
    const controller = new AbortController();
    abort.current = controller;
    const answer = (update: (previous: string) => string) => abort.current === controller && setThread((prev) => [...prev.slice(0, -1), { role: "assistant", text: update(prev[prev.length - 1].text) }]);
    try {
      if (!conversation.current) {
        const created = await fetch("/api/assistant/conversations", { method: "POST", signal: controller.signal });
        if (!created.ok) return void answer(() => "No se pudo iniciar la conversación.");
        conversation.current = ((await created.json()) as { id: string }).id;
        setConversationId(conversation.current);
      }
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: conversation.current, content: text, preferKey: "1" }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) return void answer(() => "No se pudo obtener respuesta. Inténtalo de nuevo.");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const reply = createAnswerReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const { text: more } = reply.push(decoder.decode(value, { stream: true }));
        if (more) answer((previous) => previous + more);
      }
      const problem = reply.problem() ?? (reply.done() ? null : PROBLEM.cut);
      if (problem) answer((previous) => [previous.trim(), problem].filter(Boolean).join("\n\n"));
    } catch (error) {
      if ((error as Error).name !== "AbortError") answer((previous) => `${previous}${previous ? "\n\n" : ""}Se interrumpió la respuesta.`);
    } finally {
      if (abort.current === controller) setAsking(false);
    }
  }, []);

  return { thread, asking, conversationId, ask };
}

export default function AskAnswer({ thread, asking, conversationId, onClose }: Omit<ReturnType<typeof useAsk>, "ask"> & { onClose: () => void }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-4 max-lg:mt-auto">
      {thread.length === 0 && (
        <>
          <p className="max-w-[65ch] text-sm leading-relaxed text-text-primary">Pregunta con tus palabras, por ejemplo «¿qué tengo pendiente hoy?». La conversación se guarda en tus chats.</p>
          <Link href="/assistant" onClick={onClose} className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-action-ink hover:underline lg:min-h-10">
            Abrir el asistente <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} aria-hidden="true" />
          </Link>
        </>
      )}
      {/* Se anuncia al terminar, no letra a letra. */}
      <div role="log" aria-busy={asking} className="flex flex-col gap-3">
        {thread.map((message, index) => (
          <p
            key={index}
            className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-text-primary ${message.role === "user" ? "max-w-[85%] self-end rounded-surface bg-nav-active px-3.5 py-2" : "max-w-[65ch]"}`}
          >
            {message.text || (asking && index === thread.length - 1 ? <span className="text-text-secondary">Pensando…</span> : "")}
          </p>
        ))}
      </div>
      {conversationId && !asking && (
        <Link href={`/assistant/${conversationId}`} onClick={onClose} className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-action-ink hover:underline lg:min-h-10">
          Seguir en el Asistente <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
