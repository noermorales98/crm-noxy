"use client";

import { useEffect, useRef } from "react";
import type { AiSkill } from "@/src/lib/ai-skills";

export const SKILL_MENU_ID = "menu-habilidades";
export const skillOptionId = (id: string) => `${SKILL_MENU_ID}-${id}`;

/** Menú de habilidades: aparece al escribir «/» al inicio. Las flechas, Enter y Escape las atiende el cuadro de texto. */
export default function SkillMenu({ matches, active, onPick }: { matches: AiSkill[]; active: number; onPick: (skill: AiSkill) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);
  if (!matches.length) return null;

  return (
    <div ref={list} id={SKILL_MENU_ID} role="listbox" aria-label="Habilidades" className="absolute bottom-full left-0 right-0 z-30 mb-2 max-h-72 overflow-y-auto rounded-surface border border-line bg-surface-elevated p-1 text-text-primary shadow-overlay">
      {matches.map((s, i) => (
        <div
          key={s.id}
          id={skillOptionId(s.id)}
          role="option"
          aria-selected={i === active}
          // Sin perder el foco del cuadro: se sigue escribiendo después del comando.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(s)}
          className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-control px-3 py-1.5 text-left lg:min-h-10 ${i === active ? "bg-nav-hover" : "hover:bg-nav-hover"}`}
        >
          <span className="text-sm font-semibold">/{s.command}</span>
          <span className="text-xs text-text-secondary-strong">{s.description || s.name}</span>
        </div>
      ))}
    </div>
  );
}
