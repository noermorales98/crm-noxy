"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import ChatInput, { COMPOSER_ID } from "./ChatInput";
import MessageBubble, { type AnswerNote } from "./MessageBubble";
import { AI_MODELS, DEFAULT_MODEL_ID, normalizeModelId } from "@/src/lib/ai-models";
import { providerOfModelId } from "@/src/lib/ai-provider";
import ChatSettings from "@/src/components/ai/ChatSettings";
import { ASSISTANT_MODEL_EVENT } from "@/src/lib/assistant-model-pref";
import ChatIdentityPicker, { CHAT_TITLE_MAX } from "@/src/components/ai/ChatIdentityPicker";
import ChatBlobatar, { randomBlobSeed, type BlobMood } from "@/src/components/ai/ChatBlobatar";
import { blobColors, chatBlobSeed } from "@/src/lib/chat-blob";
import { agentById, isAgentId, type AgentId } from "@/src/lib/ai-agents";
import { storedChatAgent } from "@/src/lib/chat-agent";
import { AgentFace, AGENT_COLOR } from "@/src/components/ai/AgentFace";
import { AgentChatBar, AgentGreeting } from "@/src/components/ai/AgentChatParts";
import { useSession } from "next-auth/react";
import { ArrowDown } from "lucide-react";
import styles from "../assistant-chat.module.css";
import {
  completeConversationTransition,
  createAssistantStreamOperationManager,
  createPendingConversationTransitionStore,
  ensureConversationTransition,
} from "@/src/lib/assistant-stream-lifecycle";
import { chartBlocks, createAnswerReader, isSoftProblem, mayStillBeAnswered, PROBLEM, promisedCharts, requestProblem, SLOW_MS, withoutCharts } from "@/src/lib/assistant-answer";
import { chatTitle as titleFrom } from "@/src/lib/chat-title";

function AgentHomeFallback() {
  return <div className="h-full w-full bg-surface-app" aria-hidden="true" />;
}

const AgentHome = dynamic(
  () => import("@/app/assistant/new/_components/AgentHome"),
  {
    ssr: false,
    loading: AgentHomeFallback,
  },
);

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  model?: string;
  keyUsed?: string;
  accountLabel?: string;
  /** Qué pasó con la respuesta, aparte de su texto. */
  note?: AnswerNote;
  /** Escrita en esta pantalla y por primera vez: sus tarjetas automáticas pueden correr. */
  fresh?: boolean;
  /** Hueco de una respuesta que quizá se sigue escribiendo en otra pantalla: id de su pregunta. */
  pendingFor?: string;
}

interface Props {
  conversationId: string;
  title?: string;
  initialMessages: Message[];
  emptyExperience?: "references";
  /** Registro o pantalla que se consultaba cuando empezó el chat. */
  contextLabel?: string | null;
  contextPage?: string | null;
  /** Agente del equipo con el que se abre un chat nuevo (?agente=…). */
  initialAgent?: AgentId | null;
  /** Un chat nuevo ya tiene id y la dirección va a cambiar a la suya. */
  onPublished?: (id: string) => void;
}

const CONTEXT_KIND: Record<string, string> = { deal: "Deal", contact: "Contacto", company: "Empresa", appointment: "Cita", quote: "Cotización", client: "Cliente", project: "Proyecto", task: "Tarea", tasks: "Tareas", pipeline: "Pipeline", companies: "Empresas", email: "Correo" };

const MARKER_MAP: Record<string, string> = {
  P: "primaria",
  S: "secundaria",
  F: "fallback",
  G: "rfallback",
};

function getStored(key: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

function setStored(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch {}
}

/**
 * Una pregunta guardada sin respuesta se dice. Si es reciente quizá se está contestando en otra pantalla: se espera, sin
 * ofrecer «Reintentar», que guardaría dos respuestas. Si no, se puede repetir.
 */
function withUnanswered(messages: Message[]): Message[] {
  const last = messages[messages.length - 1];
  if (last?.role !== "user") return messages;
  const pending = mayStillBeAnswered(last.createdAt, Date.now());
  return [...messages, {
    id: `${last.id}-sin-respuesta`, role: "assistant", content: "", createdAt: last.createdAt,
    note: pending ? { text: PROBLEM.pending, soft: true } : { text: PROBLEM.unanswered },
    pendingFor: pending ? last.id : undefined,
  }];
}

/** Con ratón y teclado, el foco vuelve a la caja. En el teléfono no: abriría el teclado sobre la respuesta. */
function focusComposer() {
  if (window.matchMedia("(pointer: fine)").matches) document.getElementById(COMPOSER_ID)?.focus();
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === "AbortError"
    : typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

/** Nombre legible de un modelo que no está en la lista fija (p. ej. uno de NVIDIA): «nvidia:z-ai/glm-5.3-flash» → «glm-5.3-flash». */
function prettyModelName(id: string): string {
  const bare = id.replace(/^nvidia:/, "").replace(/:free$/, "");
  return bare.split("/").pop() || id;
}

function defaultKeyUsed(modelId: string, preferKey: "1" | "2"): string | undefined {
  if (providerOfModelId(modelId) !== "openrouter") return undefined;
  return preferKey === "2" ? "secundaria" : "primaria";
}

export default function ChatView({ conversationId, title = "", initialMessages, emptyExperience, contextLabel, contextPage, initialAgent = null, onPublished }: Props) {
  const { data: session } = useSession();
  const [messages, setMessages] = useState<Message[]>(() => withUnanswered(initialMessages));
  const [streaming, setStreaming] = useState(false);
  // El modelo ya aceptó la pregunta: la espera deja de ser por el CRM.
  const [connected, setConnected] = useState(false);
  // Id real del chat, también antes de que la dirección cambie.
  const [chatId, setChatId] = useState(conversationId);
  const [heading, setHeading] = useState(title);
  // Lo que oye el lector de pantalla: una frase al empezar, si tarda y al terminar. Nunca el texto letra a letra.
  const [spoken, setSpoken] = useState("");
  const [model, setModel] = useState<string>(DEFAULT_MODEL_ID);
  const [preferredKey, setPreferredKey] = useState<"1" | "2">("1");
  // Nombres de TODOS los modelos disponibles (también los de NVIDIA): sin esto un modelo fuera de la lista fija se mostraba como Gemma.
  // Cada chat tiene su propia criatura: la de un chat guardado se recuerda por su id; la de uno nuevo es al azar.
  const [blobSeed, setBlobSeed] = useState(conversationId);
  const [justFinished, setJustFinished] = useState(false);
  // Agente del equipo con el que se habla (null = asistente general). Cada chat guardado recuerda el suyo en el navegador.
  const [agent, setAgent] = useState<AgentId | null>(initialAgent);
  const agentRef = useRef<AgentId | null>(initialAgent);
  const activeAgent = agentById(agent);
  // Nombre que la persona le puso al chat (vacío = automático, del primer mensaje).
  const [chatTitle, setChatTitle] = useState("");
  const [modelNames, setModelNames] = useState<Record<string, string>>({});
  const nameOfModel = (id: string) => modelNames[id] ?? AI_MODELS.find((m) => m.id === id)?.name ?? prettyModelName(id);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  // El chat sigue a la respuesta solo si ya estabas abajo: leer algo de arriba mientras contesta no te mueve.
  const followRef = useRef(true);
  const lastScrollRef = useRef({ top: 0, height: 0 });
  const [atBottom, setAtBottom] = useState(true);
  const streamingIdRef = useRef<string | null>(null);
  const messagesRef = useRef(messages);
  const activeConversationIdRef = useRef(conversationId);
  const [streamManager] = useState(createAssistantStreamOperationManager);
  const [conversationTransitions] = useState(createPendingConversationTransitionStore);

  useEffect(() => {
    streamManager.abortCurrent();
    conversationTransitions.discard();
    activeConversationIdRef.current = conversationId;
    streamingIdRef.current = null;
    setStreaming(false);
    setChatId(conversationId);
  }, [conversationId, conversationTransitions, streamManager]);

  // Solo al cambiar de conversación: si dependiera de `initialMessages`, un render del servidor (p. ej. tras el
  // replaceState de la primera respuesta) vaciaría el chat que se está viendo.
  const initialMessagesRef = useRef(initialMessages);
  initialMessagesRef.current = initialMessages;
  const titleRef = useRef(title);
  titleRef.current = title;
  useEffect(() => {
    setMessages(withUnanswered(initialMessagesRef.current));
    setHeading(titleRef.current);
    setSpoken("");
  }, [conversationId]);
  const waitingFor = messages.find((m) => m.pendingFor);
  const pendingFor = waitingFor?.pendingFor;
  const askedAt = waitingFor?.createdAt;
  useEffect(() => {
    if (!pendingFor || !askedAt) return;
    const controller = new AbortController();
    const replace = (next: Partial<Message>) => setMessages((prev) => prev.map((m) => m.pendingFor === pendingFor ? { ...m, note: undefined, pendingFor: undefined, ...next } : m));
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/assistant/conversations/${conversationId}`, { cache: "no-store", signal: controller.signal });
        const saved: Message[] = res.ok ? (await res.json()).messages : [];
        if (controller.signal.aborted) return;
        const answer = saved[saved.findIndex((m) => m.id === pendingFor) + 1];
        if (answer?.role === "assistant" && saved.some((m) => m.id === pendingFor)) {
          replace({ id: answer.id, content: answer.content });
          setSpoken("Respuesta lista.");
          return;
        }
      } catch { /* sin conexión: se vuelve a mirar hasta que se acabe el tiempo */ }
      if (!controller.signal.aborted && !mayStillBeAnswered(askedAt, Date.now())) replace({ note: { text: PROBLEM.unanswered } });
    }, 4_000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [pendingFor, askedAt, conversationId]);
  useEffect(() => {
    if (!streaming) return;
    const timer = setTimeout(() => setSpoken("Está tardando más de lo normal. Puedes esperar o detenerlo."), SLOW_MS);
    return () => clearTimeout(timer);
  }, [streaming]);

  useEffect(() => () => {
    conversationTransitions.discard();
    streamManager.dispose();
  }, [conversationTransitions, streamManager]);

  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => {
    // El primer render (servidor y cliente) usa solo el id; la cara recordada en el navegador o el sorteo del chat nuevo se aplican ya montado.
    setBlobSeed(conversationId === "new" ? randomBlobSeed() : chatBlobSeed(conversationId));
  }, [conversationId]);
  useEffect(() => {
    // El agente guardado en la base manda; localStorage solo cubre chats creados antes de la columna.
    const saved = conversationId === "new" ? initialAgent : (initialAgent ?? storedChatAgent(conversationId));
    const next = isAgentId(saved) ? saved : null;
    setAgent(next);
    agentRef.current = next;
  }, [conversationId, initialAgent]);
  const colors = blobColors(blobSeed);
  // En un chat guardado, cambiar la cara se recuerda en el navegador y el nombre se guarda en el servidor.
  const changeSeed = (next: string) => {
    setBlobSeed(next);
    if (activeConversationIdRef.current !== "new") {
      setStored(`assistant-blob-${activeConversationIdRef.current}`, next);
      window.dispatchEvent(new CustomEvent("assistant:conversations-changed"));
    }
  };
  const changeTitle = (next: string) => {
    setChatTitle(next);
  };
  const identityPicker = (size: number) => (
    <ChatIdentityPicker seed={blobSeed} onSeedChange={changeSeed} title={chatTitle} onTitleChange={changeTitle} size={size} mood={mood} />
  );
  // Con un agente, tus mensajes van del color de su figura (como en English On).
  const chatVars = (activeAgent
    ? { "--chat-bubble": AGENT_COLOR[activeAgent.figura], "--chat-bubble-text": "#0B0B18" }
    : { "--chat-bubble": colors.bubble, "--chat-bubble-text": colors.text }) as React.CSSProperties;
  // Contenta unos segundos al terminar de responder.
  const wasStreaming = useRef(false);
  useEffect(() => {
    if (wasStreaming.current && !streaming) {
      setJustFinished(true);
      const t = setTimeout(() => setJustFinished(false), 2200);
      wasStreaming.current = streaming;
      return () => clearTimeout(t);
    }
    wasStreaming.current = streaming;
  }, [streaming]);
  const mood: BlobMood = streaming ? "thinking" : justFinished ? "happy" : "idle";
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/ai/models", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { id: string; name: string }[]) => setModelNames(Object.fromEntries(list.map((m) => [m.id, m.name]))))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const storedModel = getStored("assistant-model", DEFAULT_MODEL_ID);
    const normalizedModel = normalizeModelId(storedModel);
    setModel(normalizedModel);
    if (normalizedModel !== storedModel) setStored("assistant-model", normalizedModel);
    setPreferredKey((getStored("assistant-preferred-key", "1") as "1" | "2"));
  }, []);
  useEffect(() => {
    const scrollArea = scrollAreaRef.current;
    if (!scrollArea || !followRef.current) return;
    scrollArea.scrollTop = scrollArea.scrollHeight;
  }, [messages]);
  // Un gráfico o una tarjeta crecen después de pintarse el texto: si seguías abajo, el final sigue a la vista.
  const hasMessages = messages.length > 0;
  useEffect(() => {
    const scrollArea = scrollAreaRef.current;
    const column = scrollArea?.firstElementChild;
    if (!scrollArea || !column || !hasMessages) return;
    const observer = new ResizeObserver(() => {
      if (followRef.current) scrollArea.scrollTop = scrollArea.scrollHeight;
      else if (scrollArea.scrollHeight - scrollArea.scrollTop - scrollArea.clientHeight >= 80) setAtBottom(false);
    });
    observer.observe(column);
    observer.observe(scrollArea);
    return () => observer.disconnect();
  }, [hasMessages]);
  const onScroll = () => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    // Subir a mano, aunque sea poco, deja de seguir. Si el chat encoge, el navegador también sube, pero eso no cuenta.
    const last = lastScrollRef.current;
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
    if (!atEnd && el.scrollTop < last.top && el.scrollHeight >= last.height) followRef.current = false;
    else if (near) followRef.current = true;
    lastScrollRef.current = { top: el.scrollTop, height: el.scrollHeight };
    setAtBottom(near || followRef.current);
  };
  const goToBottom = () => {
    followRef.current = true;
    setAtBottom(true);
    const el = scrollAreaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const switchModel = (newModelId: string) => {
    setModel(newModelId);
    setStored("assistant-model", newModelId);
  };
  // El modelo se elige en «Ajustes del asistente»: el chat abierto lo adopta al momento.
  useEffect(() => {
    const onChange = (event: Event) => setModel(normalizeModelId((event as CustomEvent<string>).detail));
    window.addEventListener(ASSISTANT_MODEL_EVENT, onChange);
    return () => window.removeEventListener(ASSISTANT_MODEL_EVENT, onChange);
  }, []);

  const stopStreaming = () => {
    streamManager.abortCurrent();
    focusComposer();
  };

  /**
   * Cierra una respuesta. Si falló o se detuvo, se dice debajo de lo que ya había; un reintento que no termina devuelve
   * la respuesta anterior, que es la que sigue guardada.
   */
  const settle = (assistantId: string, problem: string | null, previous?: Message) => {
    const failed = problem !== null && !isSoftProblem(problem);
    setSpoken(problem ?? "Respuesta lista.");
    if (!problem) return;
    setMessages((prev) => prev.map((m) => {
      if (m.id !== assistantId) return m;
      if (failed && previous && (previous.note ? withoutCharts(previous.content) : previous.content).trim()) return { ...previous, fresh: false, note: { text: `${problem} Esta es la respuesta anterior.` } };
      return { ...m, note: { text: problem, soft: !failed } };
    }));
  };

  const streamIntoMessage = async (
    assistantId: string,
    userContent: string,
    activeModel: string,
    activeKey: "1" | "2",
    onKeyDetected?: (key: string) => void,
    accountId?: string,
    onResponseMeta?: (meta: { model?: string; accountLabel?: string }) => void,
    { title, previous }: { title?: string; previous?: Message } = {},
  ) => {
    const operation = streamManager.start();
    const operationConversationId = activeConversationIdRef.current;
    const transitionScope = conversationTransitions.captureScope();
    let problem: string | null = null;
    setConnected(false);
    setSpoken("Pensando.");

    try {
      const pendingConversation = conversationTransitions.currentFor(operationConversationId);
      const conversation = pendingConversation ?? await ensureConversationTransition(
        operationConversationId,
        operation.signal,
      );
      if (!operation.isCurrent()) return;
      if (!conversation) {
        problem = requestProblem(500);
        return;
      }
      if (operationConversationId === "new" && !pendingConversation) {
        if (!conversationTransitions.remember(conversation, transitionScope)) return;
        activeConversationIdRef.current = conversation.id;
        setChatId(conversation.id);
        setStored(`assistant-blob-${conversation.id}`, blobSeed);
        if (agentRef.current) setStored(`assistant-agent-${conversation.id}`, agentRef.current);
      }

      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: conversation.id, content: userContent, model: activeModel, preferKey: activeKey, accountId, agent: agentRef.current ?? undefined, title: chatTitle.trim().slice(0, CHAT_TITLE_MAX) || undefined, suggestedTitle: title, retry: previous !== undefined }),
        signal: operation.signal,
      });

      if (!operation.isCurrent()) return;
      if (!res.ok || !res.body) {
        problem = requestProblem(res.status);
        return;
      }
      setConnected(true);

      // El servidor dice con qué modelo y cuenta respondió de verdad (puede haber cambiado si el pedido falló).
      const headerValue = (name: string) => {
        const raw = res.headers.get(name);
        if (!raw) return undefined;
        try { return decodeURIComponent(raw); } catch { return raw; }
      };
      if (operation.isCurrent()) onResponseMeta?.({ model: headerValue("X-AI-Model-Used"), accountLabel: headerValue("X-AI-Account-Used") });

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const answer = createAnswerReader();
      let streamCompleted = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (!operation.isCurrent()) break;
          if (done) {
            streamCompleted = true;
            break;
          }
          const { text, account } = answer.push(decoder.decode(value, { stream: true }));
          const key = account && MARKER_MAP[account];
          if (key) onKeyDetected?.(key);
          if (!text) continue;
          setMessages((prev) =>
            prev.map((m) => m.id === assistantId ? { ...m, content: m.content + text } : m),
          );
        }
      } catch (error: unknown) {
        if (!isAbortError(error)) problem = PROBLEM.cut;
      } finally {
        reader.releaseLock();
      }
      problem ??= answer.problem() ?? (streamCompleted && !answer.done() ? PROBLEM.cut : null);

      // Un chat nuevo que se detuvo a medias también queda en el historial: el servidor ya guardó la pregunta. Al salir a
      // otro chat no se publica (el efecto de arriba descarta la transición).
      if (
        (operation.signal.aborted || (streamCompleted && operation.isCurrent()))
        && activeConversationIdRef.current === conversation.id
      ) {
        const completion = conversation.publishAfterStream
          ? conversationTransitions.publish(conversation, transitionScope)
          : completeConversationTransition(conversation);
        if (completion) {
          onPublished?.(conversation.id);
          window.history.replaceState(null, "", completion.url);
          if (completion.notifySidebar) {
            window.dispatchEvent(new CustomEvent("assistant:conversations-changed"));
          }
        }
      }
    } catch (error: unknown) {
      if (!isAbortError(error) && operation.isCurrent()) {
        problem = requestProblem();
      }
    } finally {
      if (operation.finish()) {
        // Si se cambió de chat, esta respuesta ya no está en la pantalla.
        if (streamingIdRef.current === assistantId) settle(assistantId, operation.signal.aborted ? PROBLEM.stopped : problem, previous);
        setStreaming(false);
        streamingIdRef.current = null;
      }
    }
  };

  /** Los gráficos de una plantilla no dependen del modelo: se ven desde el primer momento, mientras él escribe. */
  const openingFor = (question: string) => chartBlocks(promisedCharts(question, { role: session?.role, permissions: session?.permissions }, agentRef.current));

  const sendMessage = async (content: string, title?: string) => {
    followRef.current = true;
    setAtBottom(true);
    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };
    const assistantId = crypto.randomUUID();
    streamingIdRef.current = assistantId;
    if (!heading) setHeading(chatTitle.trim() || title || titleFrom(content));

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: assistantId,
        role: "assistant",
        content: openingFor(content),
        createdAt: new Date().toISOString(),
        fresh: true,
        model,
        keyUsed: defaultKeyUsed(model, preferredKey),
      },
    ]);
    setStreaming(true);
    focusComposer();

    await streamIntoMessage(assistantId, content, model, preferredKey, (key) => {
      setMessages((prev) =>
        prev.map((m) => m.id === assistantId ? { ...m, keyUsed: key } : m),
      );
    }, undefined, (meta) => {
      setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, model: meta.model ?? m.model, accountLabel: meta.accountLabel } : m));
    }, { title });
  };

  const retryMessage = async (assistantMsgId: string, newModelId: string, accountId?: string) => {
    if (streaming) return;

    const currentMessages = messagesRef.current;
    const msgIdx = currentMessages.findIndex((m) => m.id === assistantMsgId);
    if (msgIdx < 0) return;

    const userMsg = currentMessages.slice(0, msgIdx).reverse().find((m) => m.role === "user");
    if (!userMsg) return;

    const previous = currentMessages[msgIdx];
    // «Reintentar» repite con el modelo que contestó; solo elegir otro lo deja como preferido.
    if (newModelId !== (currentMessages[msgIdx].model ?? model)) switchModel(newModelId);

    const newAssistantId = crypto.randomUUID();
    streamingIdRef.current = newAssistantId;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === assistantMsgId
          ? {
              id: newAssistantId,
              role: "assistant",
              content: openingFor(userMsg.content),
              createdAt: new Date().toISOString(),
              model: newModelId,
              keyUsed: defaultKeyUsed(newModelId, preferredKey),
            }
          : m,
      ),
    );
    setStreaming(true);
    focusComposer();

    await streamIntoMessage(newAssistantId, userMsg.content, newModelId, preferredKey, (key) => {
      setMessages((prev) =>
        prev.map((m) => m.id === newAssistantId ? { ...m, keyUsed: key } : m),
      );
    }, accountId, (meta) => {
      setMessages((prev) => prev.map((m) => m.id === newAssistantId ? { ...m, model: meta.model ?? m.model, accountLabel: meta.accountLabel } : m));
    }, { previous });
  };

  const isEmpty = messages.length === 0;

  // Chat nuevo sin agente: la pantalla del equipo. Tocar un agente abre su chat (?agente=…).
  if (isEmpty && emptyExperience === "references" && !activeAgent) {
    return <AgentHome corner={<ChatSettings />} onSend={sendMessage} busy={streaming} />;
  }

  return (
    <div className={styles.experience} style={chatVars}>
      <header className={styles.chatHeader}>
        {activeAgent ? <AgentChatBar agent={activeAgent} canRestart={!isEmpty && !streaming} title={heading} /> : <h1 className={styles.chatTitle}>{heading || "Chat nuevo"}</h1>}
        <ChatSettings inline />
      </header>
      <p role="status" className="sr-only">{spoken}</p>
      <div ref={scrollAreaRef} onScroll={onScroll} className={styles.scrollArea}>
        <div className={styles.messageColumn}>
          {isEmpty && activeAgent ? (
            <AgentGreeting agent={activeAgent} name={session?.user?.name} onAsk={sendMessage} disabled={streaming} />
          ) : isEmpty ? (
            <div className={styles.emptyState}>
              {identityPicker(132)}
              <div>
                <h2 className={styles.emptyTitle}>¿En qué puedo ayudarte?</h2>
                <p className={styles.emptyCopy}>Puedo consultar tu CRM, crear registros, redactar emails y más.</p>
              </div>
            </div>
          ) : (
            <>
            {contextLabel && (
              <p className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-text-secondary" aria-label="Contexto de este chat">
                <span className="font-semibold">Contexto:</span>
                <span className="rounded-full bg-surface-sidebar px-2.5 py-1 font-medium text-text-primary">{contextPage && CONTEXT_KIND[contextPage] ? `${CONTEXT_KIND[contextPage]} · ` : ""}{contextLabel}</span>
              </p>
            )}
            {messages.map((m, i) => {
              const writing = streaming && m.id === streamingIdRef.current;
              const last = i === messages.length - 1;
              return (
                <MessageBubble
                  key={m.id}
                  presentation="soft-card"
                  role={m.role}
                  content={m.content}
                  streaming={writing}
                  waiting={{ connected, opening: activeAgent?.frases[0] }}
                  note={m.note}
                  fresh={m.fresh}
                  chatId={chatId === "new" ? undefined : chatId}
                  modelName={m.model ? nameOfModel(m.model) : undefined}
                  currentModelId={m.model ?? model}
                  keyUsed={m.keyUsed}
                  accountLabel={m.accountLabel}
                  avatar={m.role === "user" ? undefined : activeAgent ? <AgentFace shape={activeAgent.figura} className="size-8" thinking={writing} /> : <ChatBlobatar still seed={blobSeed} size={32} mood={writing ? "thinking" : last && justFinished && !m.note ? "happy" : "idle"} />}
                  onRetry={m.role === "assistant" && last && !m.pendingFor ? (newModelId, accountId) => retryMessage(m.id, newModelId, accountId) : undefined}
                />
              );
            })}
            </>
          )}
        </div>
      </div>
      <div className={styles.composerDock}>
        {!atBottom && !isEmpty && (
          <button type="button" onClick={goToBottom} className={styles.toBottom}>
            <ArrowDown size={14} aria-hidden="true" />
            Ir al final
          </button>
        )}
        <ChatInput
          onSend={sendMessage}
          onStop={stopStreaming}
          busy={streaming}
          agent={activeAgent?.id ?? null}
          placeholder={activeAgent ? `Pregúntale a ${activeAgent.nombre}…` : undefined}
          agentName={activeAgent?.nombre}
        />
      </div>
    </div>
  );
}
