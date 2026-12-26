"use client";

import { useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ChartLineData01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Dialog } from "@/src/components/ui";
import { useAiSkills } from "@/src/hooks/useAiSkills";
import type { AgentId } from "@/src/lib/ai-agents";
import type { AiSkill } from "@/src/lib/ai-skills";
import type { Viewer } from "@/src/lib/assistant-datasets";
import { firstBlank, pickerGroups, type AssistantTemplate } from "@/src/lib/assistant-templates";

interface Props {
  viewer: Viewer;
  agent: AgentId | null;
  onTemplate: (template: AssistantTemplate) => void;
  onSkill: (skill: AiSkill) => void;
  onClose: () => void;
}

/** Plantillas por área y, al final, las habilidades de la organización: todo lo que se puede pedir sin escribirlo. */
export default function TemplatePicker({ viewer, agent, onTemplate, onSkill, onClose }: Props) {
  const skills = useAiSkills();
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const groups = useMemo(() => pickerGroups({ viewer, skills, query, agent }), [viewer, skills, query, agent]);
  const row = "crm-press flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-2 text-left transition-colors hover:bg-nav-hover";

  return (
    <Dialog title="Plantillas" onClose={onClose} initialFocus={search} wide>
      <div className="relative">
        <HugeiconsIcon icon={Search01Icon} size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary-strong" />
        <input
          ref={search}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar: cobros, tareas, guion…"
          aria-label="Buscar plantillas y habilidades"
          className="min-h-11 w-full rounded-control border border-line bg-surface-elevated pl-9 pr-3 text-base text-text-primary placeholder:text-text-secondary-strong lg:min-h-10 lg:text-sm"
        />
      </div>
      {groups.length === 0 && (
        <p role="status" className="px-1 py-6 text-sm text-text-secondary-strong">{query ? `No hay plantillas con «${query}». Escríbelo con tus palabras en el chat.` : "No hay plantillas para las secciones que puedes abrir."}</p>
      )}
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label} className="mt-4">
          <h3 className="px-3 pb-1 text-xs font-semibold text-text-secondary-strong">{group.label}</h3>
          <ul>
            {group.items.map((item) => item.kind === "template" ? (
              <li key={item.template.id}>
                <button type="button" className={row} onClick={() => onTemplate(item.template)}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-text-primary">{item.template.title}</span>
                    <span className="block text-xs text-text-secondary-strong">{item.template.hint}{firstBlank(item.template.prompt) ? " · la completas tú" : ""}</span>
                  </span>
                  {item.template.charts && <HugeiconsIcon icon={ChartLineData01Icon} size={16} className="shrink-0 text-text-secondary-strong" aria-label="Con gráfico" />}
                </button>
              </li>
            ) : (
              <li key={item.skill.id}>
                <button type="button" className={row} onClick={() => onSkill(item.skill)}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-text-primary">{item.skill.name}</span>
                    <span className="block text-xs text-text-secondary-strong">/{item.skill.command}{item.skill.description ? ` · ${item.skill.description}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}
