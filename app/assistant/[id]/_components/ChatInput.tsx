"use client";
import { useRef, useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { DashboardSquare01Icon } from "@hugeicons/core-free-icons";
import { Square } from "lucide-react";
import SkillMenu, { SKILL_MENU_ID, skillOptionId } from "@/src/components/ai/SkillMenu";
import TemplatePicker from "@/src/components/ai/TemplatePicker";
import AnimatedSendButton from "@/app/assistant/new/_components/AnimatedSendButton";
import { useAiSkills } from "@/src/hooks/useAiSkills";
import type { AgentId } from "@/src/lib/ai-agents";
import { suggestSkills, type AiSkill } from "@/src/lib/ai-skills";
import { firstBlank, type AssistantTemplate } from "@/src/lib/assistant-templates";
import styles from "../assistant-chat.module.css";

export const COMPOSER_ID = "caja-del-asistente";

interface Props {
  /** `title` es el nombre que tendrá el chat si este es su primer mensaje. */
  onSend: (content: string, title?: string) => void;
  onStop?: () => void;
  /** Hay una respuesta en camino: se puede seguir escribiendo, pero no enviar. */
  busy: boolean;
  agent?: AgentId | null;
  /** Texto de ejemplo de la caja («Pregúntale a Sunny…» en el chat de un agente). */
  placeholder?: string;
  /** Nombre del agente del chat, para el aviso y la etiqueta del cuadro; sin agente, «El asistente». */
  agentName?: string;
  /** En la pantalla de entrada la caja va arriba, sin margen inferior ni aviso. */
  inline?: boolean;
}

export default function ChatInput({ onSend, onStop, busy, agent = null, placeholder = "Escribe, o usa / para habilidades", agentName, inline = false }: Props) {
  const { data: session } = useSession();
  const [value, setValue] = useState("");
  const [picking, setPicking] = useState(false);
  const [active, setActive] = useState(0);
  const [menuClosed, setMenuClosed] = useState(false);
  // Hueco «[…]» de una plantilla: queda seleccionado para escribir encima.
  const [blank, setBlank] = useState<{ start: number; end: number } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const viewer = { role: session?.role, permissions: session?.permissions };

  const wantsSkills = value.startsWith("/") && !/\s/.test(value);
  const skills = useAiSkills(wantsSkills);
  const matches = wantsSkills && !menuClosed ? suggestSkills(value, skills) : [];
  const current = Math.min(active, Math.max(0, matches.length - 1));

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!blank || !el) return;
    el.focus();
    el.setSelectionRange(blank.start, blank.end);
  }, [blank]);

  const change = (next: string) => {
    setValue(next);
    setActive(0);
    setMenuClosed(false);
  };

  const pickSkill = (skill: AiSkill) => {
    setPicking(false);
    const next = `/${skill.command} `;
    change(next);
    setBlank({ start: next.length, end: next.length });
  };

  const pickTemplate = (template: AssistantTemplate) => {
    setPicking(false);
    const gap = firstBlank(template.prompt);
    // Con un hueco por llenar, o con una respuesta en camino, la plantilla espera escrita en la caja.
    if (!gap && !busy) return onSend(template.prompt, template.title);
    change(template.prompt);
    setBlank(gap ?? { start: template.prompt.length, end: template.prompt.length });
  };

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    onSend(trimmed);
    change("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (matches.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setActive((current + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMenuClosed(true);
        return;
      }
      if ((e.key === "Enter" && !e.shiftKey) || (e.key === "Tab" && !e.shiftKey)) {
        e.preventDefault();
        pickSkill(matches[current]);
        return;
      }
    }
    // En el teléfono no hay Mayús+Intro: ahí Intro hace un salto de línea y se envía con el botón.
    const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    if (e.key === "Enter" && !e.shiftKey && (!touch || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={`${styles.composerOuter} ${inline ? styles.composerInline : ""}`}>
      <SkillMenu matches={matches} active={current} onPick={pickSkill} />
      <div className={styles.composerInner}>
        <textarea
          ref={textareaRef}
          id={COMPOSER_ID}
          value={value}
          onChange={(e) => change(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={`Mensaje para ${agentName ?? "el asistente"}`}
          aria-autocomplete="list"
          aria-controls={matches.length ? SKILL_MENU_ID : undefined}
          aria-activedescendant={matches.length ? skillOptionId(matches[current].id) : undefined}
          placeholder={placeholder}
          rows={1}
          className={styles.textarea}
        />

        <div className={styles.composerToolbar}>
          {/* El modelo se elige en «Ajustes del asistente», no en la caja de texto. */}
          <button type="button" onClick={() => setPicking(true)} aria-haspopup="dialog" className={styles.templatesButton}>
            <HugeiconsIcon icon={DashboardSquare01Icon} size={16} aria-hidden="true" />
            Plantillas
          </button>

          <div className={styles.composerActions}>
            {busy ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Detener generación"
                title="Detener"
                className={styles.stopButton}
              >
                <Square size={14} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              <div className={styles.sendControl}>
                <AnimatedSendButton disabled={!value.trim()} onClick={submit} />
              </div>
            )}
          </div>
        </div>
      </div>
      {!inline && (
        <p className={styles.disclaimer}>
          {agentName ?? "El asistente"} puede equivocarse. Verifica la información importante.
        </p>
      )}
      {picking && <TemplatePicker viewer={viewer} agent={agent} onTemplate={pickTemplate} onSkill={pickSkill} onClose={() => setPicking(false)} />}
    </div>
  );
}
