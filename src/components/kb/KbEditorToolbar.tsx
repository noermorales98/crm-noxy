"use client";

import { useState, useSyncExternalStore } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  CheckListIcon, CodeIcon, Heading01Icon, Heading02Icon, Heading03Icon, Image01Icon, LeftToRightListBulletIcon,
  LeftToRightListNumberIcon, Link01Icon, MinusSignIcon, QuoteDownIcon, SmileIcon, SourceCodeIcon, Table01Icon,
  TextBoldIcon, TextItalicIcon, TextStrikethroughIcon,
} from "@hugeicons/core-free-icons";
import { ActionMenu } from "@/src/components/ui";
import { KbInlineIconDialog } from "@/src/components/kb/KbInlineIconDialog";
import type { KbFormat } from "@/src/lib/kb-text-format";

const TABLE = "| Columna 1 | Columna 2 | Columna 3 |\n| --- | --- | --- |\n|  |  |  |";

const noSubscribe = () => () => {};
/** ⌘ en Mac y iPhone; Ctrl en el resto. */
export function useModKey(): string {
  return useSyncExternalStore(noSubscribe, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+"), () => "Ctrl+");
}

function Tool({ icon, label, text, hint, onClick }: { icon: IconSvgElement; label: string; text?: string; hint?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      // El texto elegido no pierde la selección al tocar el botón.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-control text-sm font-medium text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:h-10 lg:w-auto lg:min-w-10 lg:px-2"
    >
      <HugeiconsIcon icon={icon} size={17} aria-hidden="true" />
      {text && <span aria-hidden="true" className="max-xl:hidden">{text}</span>}
    </button>
  );
}

/** Barra de formato: siempre a la vista al bajar, con lo más usado fuera y el resto en «Más formato». */
export function KbEditorToolbar({ onFormat, className = "" }: { onFormat: (format: KbFormat) => void; className?: string }) {
  const mod = useModKey();
  const [iconsOpen, setIconsOpen] = useState(false);
  const line = (prefix: string) => () => onFormat({ kind: "line", prefix });

  return (
    <div data-kb-toolbar role="toolbar" aria-label="Formato del texto" className={`sticky top-0 z-20 border-b border-line bg-surface-elevated ${className}`}>
      <div className="flex items-center gap-0.5 overflow-x-auto px-2 py-1 [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden">
        <ActionMenu
          portal
          label="Título de sección"
          triggerLabel="Título"
          items={[
            { key: "h1", label: "Título grande", icon: Heading01Icon, onSelect: line("# ") },
            { key: "h2", label: "Título mediano", icon: Heading02Icon, onSelect: line("## ") },
            { key: "h3", label: "Título pequeño", icon: Heading03Icon, onSelect: line("### ") },
          ]}
        />
        <Tool icon={TextBoldIcon} label="Negrita" hint={`${mod}B`} onClick={() => onFormat({ kind: "wrap", before: "**" })} />
        <Tool icon={TextItalicIcon} label="Cursiva" hint={`${mod}I`} onClick={() => onFormat({ kind: "wrap", before: "*" })} />
        <Tool icon={LeftToRightListBulletIcon} label="Lista" text="Lista" onClick={line("- ")} />
        <Tool icon={CheckListIcon} label="Lista de tareas" text="Tareas" onClick={line("- [ ] ")} />
        <Tool icon={Link01Icon} label="Enlace" text="Enlace" hint={`${mod}K`} onClick={() => onFormat(LINK_FORMAT)} />
        <ActionMenu
          portal
          label="Más formato"
          menuClassName="w-60"
          items={[
            { key: "ol", label: "Lista numerada", icon: LeftToRightListNumberIcon, onSelect: line("1. ") },
            { key: "quote", label: "Cita", icon: QuoteDownIcon, onSelect: line("> ") },
            { key: "strike", label: "Tachado", icon: TextStrikethroughIcon, onSelect: () => onFormat({ kind: "wrap", before: "~~" }) },
            { key: "table", label: "Tabla", icon: Table01Icon, onSelect: () => onFormat({ kind: "block", text: TABLE, select: [2, 11] }) },
            { key: "image", label: "Imagen por enlace", icon: Image01Icon, onSelect: () => onFormat({ kind: "wrap", before: "![descripción](", after: ")", placeholder: "https://" }) },
            { key: "icon", label: "Icono", icon: SmileIcon, onSelect: () => setIconsOpen(true) },
            { key: "hr", label: "Línea divisoria", icon: MinusSignIcon, onSelect: () => onFormat({ kind: "block", text: "---" }) },
            { key: "code", label: "Código en la línea", icon: CodeIcon, onSelect: () => onFormat({ kind: "wrap", before: "`" }) },
            { key: "pre", label: "Bloque de código", icon: SourceCodeIcon, onSelect: () => onFormat({ kind: "block", text: "```\n\n```", select: [4, 4] }) },
          ]}
        />
      </div>
      {iconsOpen && <KbInlineIconDialog onInsert={(name) => onFormat({ kind: "insert", text: `\`icon:${name}\`` })} onClose={() => setIconsOpen(false)} />}
    </div>
  );
}

export const LINK_FORMAT: KbFormat = { kind: "wrap", before: "[", after: "](https://)", placeholder: "texto del enlace" };
