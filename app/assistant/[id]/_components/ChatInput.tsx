"use client";
import { useRef, useState, useEffect } from "react";
import { Square } from "lucide-react";
import SkillMenu from "@/src/components/ai/SkillMenu";
import AnimatedSendButton from "@/app/assistant/new/_components/AnimatedSendButton";
import styles from "../assistant-chat.module.css";

interface Props {
  onSend: (content: string) => void;
  onStop?: () => void;
  disabled: boolean;
  model: string;
  onModelChange: (id: string) => void;
  /** Texto de ejemplo de la caja («Pregúntale a Sunny…» en el chat de un agente). */
  placeholder?: string;
  /** Nombre del agente del chat, para el aviso y la etiqueta del cuadro; sin agente, «El asistente». */
  agentName?: string;
}

export default function ChatInput({ onSend, onStop, disabled, model, onModelChange, placeholder = "Escribe un mensaje…", agentName }: Props) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 144)}px`;
    }
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  return (
    <div className={styles.composerOuter}>
      <SkillMenu value={value} onPick={(command) => { setValue(`/${command} `); textareaRef.current?.focus(); }} />
      <div className={styles.composerInner}>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-label={`Mensaje para ${agentName ?? "el asistente"}`}
          placeholder={placeholder}
          rows={1}
          className={styles.textarea}
        />

        <div className={styles.composerToolbar}>
          {/* El modelo se elige en «Ajustes del asistente», no en la caja de texto. */}
          <div className={styles.modelControl} />

          <div className={styles.composerActions}>
            {disabled ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Detener generación"
                className={styles.stopButton}
              >
                <Square size={13} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              <div className={styles.sendControl}>
                <AnimatedSendButton disabled={!value.trim()} onClick={submit} />
              </div>
            )}
          </div>
        </div>
      </div>
      <p className={styles.disclaimer}>
        {agentName ?? "El asistente"} puede equivocarse. Verifica la información importante.
      </p>
    </div>
  );
}
