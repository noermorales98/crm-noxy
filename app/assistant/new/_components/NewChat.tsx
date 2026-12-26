"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AgentId } from "@/src/lib/ai-agents";
import { NEW_CHAT_EVENT, NEW_CHAT_PATH, newChatStep } from "@/src/lib/new-chat-view";
import ChatView from "../../[id]/_components/ChatView";

/** Constante estable: un `[]` nuevo en cada render reiniciaba el chat al cambiar la URL tras la primera respuesta. */
const NO_MESSAGES: never[] = [];

/** El chat nuevo y su reinicio: «Nuevo chat» lo vacía siempre, también si la dirección no llega a cambiar. */
export default function NewChat({ initialAgent }: { initialAgent: AgentId | null }) {
  const pathname = usePathname() ?? NEW_CHAT_PATH;
  const router = useRouter();
  const [round, setRound] = useState(0);
  const publishedId = useRef<string | null>(null);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    if (newChatStep(seenPath, pathname, null) === "restart") setRound((n) => n + 1);
  }

  useEffect(() => {
    if (pathname === NEW_CHAT_PATH) publishedId.current = null;
    else if (newChatStep(pathname, pathname, publishedId.current) === "open") router.replace(pathname);
  }, [pathname, router]);

  useEffect(() => {
    const onNew = () => {
      if (window.location.pathname !== NEW_CHAT_PATH) return; // lo reinicia el cambio de dirección
      publishedId.current = null;
      setRound((n) => n + 1);
      // Si se dejó una respuesta a medias, su pregunta ya está guardada: que salga en la lista.
      window.dispatchEvent(new CustomEvent("assistant:conversations-changed"));
    };
    window.addEventListener(NEW_CHAT_EVENT, onNew);
    return () => window.removeEventListener(NEW_CHAT_EVENT, onNew);
  }, []);

  return (
    <ChatView
      key={round}
      conversationId="new"
      initialMessages={NO_MESSAGES}
      emptyExperience="references"
      initialAgent={initialAgent}
      onPublished={(id) => { publishedId.current = id; }}
    />
  );
}
