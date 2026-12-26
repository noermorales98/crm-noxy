"use client";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, CircleAlert, RotateCcw, Check, Copy, Maximize2, Minimize2, X } from "lucide-react";
import { AssistantMarkdown } from "@/src/components/ai/AssistantMarkdown";
import { Button } from "@/src/components/ui";
import { withoutCharts } from "@/src/lib/assistant-answer";
import styles from "../assistant-chat.module.css";
import RetryDialog from "./RetryDialog";
import ThinkingStatus, { type Waiting } from "./ThinkingStatus";
import { stripEmojis } from "@/src/lib/strip-emoji";
import {
  createReplaceableTimer,
  getDialogTabTarget,
  resolveMessageBubblePresentation,
  type MessageBubblePresentation,
} from "./message-bubble-behavior";

/** Un aviso sobre la respuesta: va aparte del texto, así un fallo nunca borra lo ya escrito. */
export interface AnswerNote {
  text: string;
  /** La respuesta sirve tal cual: se avisa sin pedir que se repita. */
  soft?: boolean;
}

interface Props {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
  modelName?: string;
  currentModelId?: string;
  keyUsed?: string;
  accountLabel?: string;
  avatar?: React.ReactNode;
  onRetry?: (modelId: string, accountId?: string) => void;
  presentation?: MessageBubblePresentation;
  /** Qué se dice mientras llega la primera palabra. */
  waiting?: Waiting;
  note?: AnswerNote;
  /** Escrita ahora y por primera vez (ver answer-scope.ts). */
  fresh?: boolean;
  chatId?: string;
}

export default function MessageBubble({
  role,
  content: rawContent,
  streaming,
  modelName,
  currentModelId,
  keyUsed,
  accountLabel,
  avatar,
  onRetry,
  presentation,
  waiting = { connected: false },
  note,
  fresh,
  chatId,
}: Props) {
  const isUser = role === "user";
  // Las respuestas de la IA se muestran sin emojis (no se tocan los bloques de código ni lo que escribe la persona).
  const content = isUser ? rawContent : stripEmojis(rawContent);
  const usesSoftCards = resolveMessageBubblePresentation(presentation) === "soft-card";
  // La primera cuenta falló y contestó la otra: se dice en palabras, no con el número de clave.
  const switchedAccount = keyUsed === "fallback" || keyUsed === "rfallback";
  const [retryOpen, setRetryOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  // Los gráficos de una plantilla salen antes que el texto: la espera sigue hasta la primera palabra.
  const hasText = isUser || withoutCharts(content).trim().length > 0;
  const fullscreenTriggerRef = useRef<HTMLButtonElement>(null);
  const fullscreenBackdropRef = useRef<HTMLDivElement>(null);
  const fullscreenDialogRef = useRef<HTMLDivElement>(null);
  const fullscreenCloseRef = useRef<HTMLButtonElement>(null);
  const copyResetTimerRef = useRef<ReturnType<typeof createReplaceableTimer> | null>(null);
  const copyLifecycleActiveRef = useRef(false);

  useEffect(() => {
    if (!fullscreen) return;

    const backdrop = fullscreenBackdropRef.current;
    const fullscreenTrigger = fullscreenTriggerRef.current;
    const backgroundElements = Array.from(document.body.children)
      .filter((element): element is HTMLElement => (
        element instanceof HTMLElement && element !== backdrop
      ))
      .map((element) => ({
        element,
        inert: element.inert,
        ariaHidden: element.getAttribute("aria-hidden"),
      }));

    for (const { element } of backgroundElements) {
      element.inert = true;
      element.setAttribute("aria-hidden", "true");
    }

    const focusFrame = window.requestAnimationFrame(() => fullscreenCloseRef.current?.focus());

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setFullscreen(false);
        return;
      }
      if (e.key !== "Tab") return;

      const focusableItems = Array.from(
        fullscreenDialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.getAttribute("aria-hidden") !== "true");
      const activeElement = document.activeElement instanceof HTMLElement
        && focusableItems.includes(document.activeElement)
        ? document.activeElement
        : null;
      const target = getDialogTabTarget(focusableItems, activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKey);
      for (const { element, inert, ariaHidden } of backgroundElements) {
        element.inert = inert;
        if (ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      }
      if (fullscreenTrigger?.isConnected) {
        fullscreenTrigger.focus();
      }
    };
  }, [fullscreen]);

  useEffect(() => {
    copyLifecycleActiveRef.current = true;
    return () => {
      copyLifecycleActiveRef.current = false;
      copyResetTimerRef.current?.dispose();
      copyResetTimerRef.current = null;
    };
  }, []);

  const answeredBy = [modelName, accountLabel, switchedAccount && "cuenta de respaldo"].filter(Boolean).join(" · ");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(withoutCharts(content).trim());
      if (!copyLifecycleActiveRef.current) return;
      setCopied(true);
      if (copyResetTimerRef.current === null) {
        copyResetTimerRef.current = createReplaceableTimer();
      }
      copyResetTimerRef.current.schedule(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div
      className={usesSoftCards
        ? `${styles.messageRow} ${isUser ? styles.userMessage : styles.assistantMessage}`
        : `flex w-full mb-4 ${isUser ? "justify-end" : "justify-start"}`}
    >
      {!isUser && avatar && <div className="shrink-0 mt-0.5 mr-1">{avatar}</div>}
      {!isUser && !avatar && (
        <div
          className={usesSoftCards
            ? styles.assistantAvatar
            : "shrink-0 w-7 h-7 rounded-full bg-[#EBEDFA] flex items-center justify-center mr-3 mt-0.5"}
          aria-hidden="true"
        >
          <span className={usesSoftCards ? undefined : "text-action-ink text-xs font-bold"}>AI</span>
        </div>
      )}

      {/* min-w-0 prevents the flex item from growing past max-w-[85%] */}
      <div
        className={usesSoftCards
          ? styles.messageStack
          : `min-w-0 max-w-[85%] flex flex-col ${isUser ? "items-end" : "items-start"}`}
      >
        {isUser ? (
          /* User bubble */
          <div
            className={usesSoftCards
              ? styles.userCard
              : "rounded-surface px-4 py-3 text-sm leading-relaxed bg-action-primary text-action-primary-foreground rounded-br-sm"}
            style={{ wordBreak: "break-word", overflowWrap: "break-word" }}
          >
            <p style={{ whiteSpace: "pre-wrap" }}><span className="sr-only">Tú: </span>{content}</p>
          </div>
        ) : (
          /* Assistant bubble — full height, horizontal scroll only for code/tables */
          <div
            className={usesSoftCards
              ? styles.assistantCard
              : "w-full flex flex-col rounded-surface border border-border-subtle bg-surface-elevated text-text-primary rounded-bl-sm overflow-hidden"}
          >

            {/* Content — no vertical scroll, only horizontal clipping */}
            <div
              className={usesSoftCards
                ? styles.messageContent
                : "px-4 py-3 text-sm leading-relaxed overflow-x-hidden"}
              style={{ wordBreak: "break-word", overflowWrap: "break-word" }}
            >
              <span className="sr-only">Asistente: </span>
              <AssistantMarkdown content={content} streaming={streaming} fresh={fresh} chatId={chatId} />
              {streaming && !hasText && <ThinkingStatus {...waiting} />}
              {note && !streaming && (
                <div className={styles.note}>
                  <CircleAlert size={18} aria-hidden="true" />
                  <p>{note.text}</p>
                  {onRetry && currentModelId && !note.soft && (
                    <Button variant="secondary" onClick={() => onRetry(currentModelId)}>Reintentar</Button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Meta row: model · reintentar · key · copiar */}
        {!isUser && !streaming && (hasText || onRetry) && (
          <div
            className={usesSoftCards
              ? styles.metaRow
              : "relative flex items-center gap-1.5 mt-1 ml-1 flex-wrap"}
          >
            {hasText && <button type="button" onClick={handleCopy} className={styles.metaButton}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
            </button>}
            {onRetry && currentModelId && (!note || note.soft) && (
              <button type="button" onClick={() => onRetry(currentModelId)} className={styles.metaButton}>
                <RotateCcw size={14} aria-hidden="true" />
                Reintentar
              </button>
            )}
            {onRetry && (
              <button type="button" onClick={() => setRetryOpen(true)} aria-haspopup="dialog" className={styles.metaButton}>
                Otro modelo
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            )}
            {hasText && <button
              ref={fullscreenTriggerRef}
              type="button"
              onClick={() => setFullscreen(true)}
              title="Ver en pantalla completa"
              aria-label="Ver respuesta en pantalla completa"
              className={`${styles.metaButton} ${styles.iconButton}`}
            >
              <Maximize2 size={14} aria-hidden="true" />
            </button>}
            {retryOpen && onRetry && (
              <RetryDialog
                currentModelId={currentModelId}
                answeredBy={hasText ? answeredBy : undefined}
                onClose={() => setRetryOpen(false)}
                onPick={(modelId, accountId) => {
                  setRetryOpen(false);
                  onRetry(modelId, accountId);
                }}
              />
            )}
          </div>
        )}
      </div>

      {isUser && avatar && <div className="shrink-0 mt-0.5 ml-3">{avatar}</div>}

      {/* Fullscreen overlay — portal to document.body */}
      {fullscreen &&
        createPortal(
          <div
            ref={fullscreenBackdropRef}
            className={usesSoftCards
              ? styles.fullscreenBackdrop
              : "fixed inset-0 z-100 bg-brand-obsidian/60 flex items-start justify-center p-6 overflow-y-auto"}
            onClick={(e) => {
              if (e.target === e.currentTarget) setFullscreen(false);
            }}
          >
            <div
              ref={fullscreenDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Respuesta del asistente en pantalla completa"
              className={usesSoftCards ? styles.fullscreenContainer : "w-full max-w-4xl my-auto"}
            >
              {/* Fullscreen bubble — same visual style as inline bubble */}
              <div className={usesSoftCards
                ? styles.fullscreenCard
                : "rounded-surface px-4 py-3 text-sm leading-relaxed bg-surface-elevated border border-border-subtle text-text-primary rounded-bl-sm relative overflow-hidden"}
              >

                {/* Close button inside fullscreen bubble (top-right corner) */}
                <button
                  ref={fullscreenCloseRef}
                  type="button"
                  onClick={() => setFullscreen(false)}
                  title="Minimizar"
                  aria-label="Cerrar pantalla completa"
                  className={usesSoftCards
                    ? `${styles.iconButton} ${styles.fullscreenClose}`
                    : "absolute top-2.5 right-2.5 p-1.5 rounded-lg text-text-secondary/40 hover:text-text-secondary transition-colors z-10"}
                >
                  <Minimize2 size={14} aria-hidden="true" />
                </button>

                {/* Full content with extra right padding to avoid overlap with close button */}
                <div
                  className={usesSoftCards ? styles.fullscreenContent : "pr-8"}
                  style={{ wordBreak: "break-word", overflowWrap: "break-word" }}
                >
                  <AssistantMarkdown content={content} streaming={streaming} chatId={chatId} />
                </div>

                {/* Minimize footer button */}
                <div className={usesSoftCards ? styles.fullscreenFooter : "flex justify-end px-0 pt-3 pb-0"}>
                  <button
                    type="button"
                    onClick={() => setFullscreen(false)}
                    className={usesSoftCards
                      ? styles.metaButton
                      : "flex items-center gap-1.5 text-xs text-text-secondary/50 hover:text-text-secondary transition-colors"}
                  >
                    <X size={11} aria-hidden="true" />
                    Cerrar pantalla completa
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
