"use client";

import { useSyncExternalStore } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  CheckListIcon, CodeIcon, Delete02Icon, Image01Icon, LeftToRightListBulletIcon, LeftToRightListNumberIcon, Link01Icon, PlusSignIcon,
  RedoIcon, TableIcon, TextBoldIcon, TextItalicIcon, TextStrikethroughIcon, Tick02Icon, UndoIcon,
} from "@hugeicons/core-free-icons";
import { toggleMark } from "prosemirror-commands";
import { redo, undo } from "prosemirror-history";
import type { Command } from "prosemirror-state";
import { addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, deleteTable } from "prosemirror-tables";
import { INSERT_ICONS, useSheetState } from "@/src/components/kb/KbSheet";
import { ActionMenu } from "@/src/components/ui";
import { KB_CALLOUTS, type KbCalloutKind } from "@/src/lib/kb-callout";
import { insertRule, setBlock, setCallout, toggleList, type KbBlockKind } from "@/src/lib/kb-doc-commands";
import { kbSchema } from "@/src/lib/kb-doc-schema";
import { KB_INSERTS } from "@/src/lib/kb-doc-slash";
import type { KbSheetController } from "@/src/lib/kb-sheet";

const noSubscribe = () => () => {};
/** ⌘ en Mac y iPhone; Ctrl en el resto. */
export function useModKey(): string {
  return useSyncExternalStore(noSubscribe, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+"), () => "Ctrl+");
}

const { marks: M } = kbSchema;
const BLOCK_NAMES: Record<KbBlockKind, string> = { text: "Texto", h1: "Título 1", h2: "Título 2", h3: "Título 3" };
const TABLE_ACTIONS: [string, Command, "danger"?][] = [
  ["Fila arriba", addRowBefore],
  ["Fila abajo", addRowAfter],
  ["Columna a la izquierda", addColumnBefore],
  ["Columna a la derecha", addColumnAfter],
  ["Eliminar fila", deleteRow, "danger"],
  ["Eliminar columna", deleteColumn, "danger"],
  ["Eliminar tabla", deleteTable, "danger"],
];

function Tool({ icon, label, hint, active, disabled, onClick }: { icon: IconSvgElement; label: string; hint?: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={hint ? `${label} (${hint})` : label}
      disabled={disabled}
      // Lo elegido en el texto sigue elegido al tocar el botón.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`flex size-11 min-h-0! min-w-0! shrink-0 items-center justify-center rounded-control outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus disabled:opacity-40 lg:size-9 ${active ? "bg-action-primary text-action-primary-foreground" : "text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary"}`}
    >
      <HugeiconsIcon icon={icon} size={17} aria-hidden="true" />
    </button>
  );
}
const Divider = () => <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-line" />;

/** Barra de la hoja: siempre a la vista al bajar, y marca lo que tiene el texto donde está el cursor. */
export function KbSheetToolbar({ sheet, className = "" }: { sheet: KbSheetController; className?: string }) {
  const mod = useModKey();
  const { active, canUndo, canRedo } = useSheetState(sheet);
  const mark = (name: "strong" | "em" | "strike" | "code") => () => sheet.run(toggleMark(M[name]));
  const style = active.block ? BLOCK_NAMES[active.block] : "Estilo";

  return (
    <div data-kb-toolbar role="toolbar" aria-label="Formato del texto" className={`sticky top-0 z-20 border-b border-line bg-surface-elevated text-text-primary ${className}`}>
      <div className="flex items-center gap-0.5 overflow-x-auto whitespace-nowrap sm:flex-wrap sm:overflow-visible px-2 py-1 [scrollbar-width:none] sm:px-4 [&>*]:shrink-0 [&::-webkit-scrollbar]:hidden">
        <Tool icon={UndoIcon} label="Deshacer" hint={`${mod}Z`} disabled={!canUndo} onClick={() => sheet.run(undo)} />
        <Tool icon={RedoIcon} label="Rehacer" hint={`${mod}⇧Z`} disabled={!canRedo} onClick={() => sheet.run(redo)} />
        <Divider />
        <ActionMenu
          portal
          label={`Estilo del texto: ${style}`}
          triggerLabel={style}
          items={(Object.keys(BLOCK_NAMES) as KbBlockKind[]).map((kind) => ({
            key: kind, label: BLOCK_NAMES[kind], icon: INSERT_ICONS[kind], disabled: active.inTable, onSelect: () => sheet.run(setBlock(kind)),
          }))}
        />
        <Divider />
        <Tool icon={TextBoldIcon} label="Negrita" hint={`${mod}B`} active={active.strong} onClick={mark("strong")} />
        <Tool icon={TextItalicIcon} label="Cursiva" hint={`${mod}I`} active={active.em} onClick={mark("em")} />
        <Tool icon={TextStrikethroughIcon} label="Tachado" active={active.strike} onClick={mark("strike")} />
        <Tool icon={Link01Icon} label={active.link ? "Editar enlace" : "Enlace"} hint={`${mod}K`} active={active.link !== null} onClick={() => sheet.open("link")} />
        <Divider />
        <Tool icon={LeftToRightListBulletIcon} label="Lista" active={active.list === "bullet"} disabled={active.inTable} onClick={() => sheet.run(toggleList("bullet"))} />
        <Tool icon={LeftToRightListNumberIcon} label="Lista numerada" active={active.list === "ordered"} disabled={active.inTable} onClick={() => sheet.run(toggleList("ordered"))} />
        <Tool icon={CheckListIcon} label="Lista de tareas" active={active.list === "task"} disabled={active.inTable} onClick={() => sheet.run(toggleList("task"))} />
        <Divider />
        <Tool icon={Image01Icon} label={active.image ? "Descripción de la imagen" : "Imagen"} active={active.image !== null} onClick={() => sheet.open("image")} />
        {active.inTable ? (
          <ActionMenu
            portal
            label="Filas y columnas"
            triggerLabel="Tabla"
            menuClassName="w-60"
            items={TABLE_ACTIONS.map(([label, command, tone]) => ({
              key: label, label, tone, icon: tone ? Delete02Icon : PlusSignIcon, disabled: !sheet.can(command), onSelect: () => sheet.run(command),
            }))}
          />
        ) : (
          <Tool icon={TableIcon} label="Tabla" onClick={() => sheet.insert("table")} />
        )}
        <Tool
          icon={INSERT_ICONS.chart}
          label={active.visual?.visual.kind === "chart" ? "Editar gráfico" : "Gráfico"}
          active={active.visual?.visual.kind === "chart"}
          disabled={!active.visual && !sheet.can(insertRule)}
          onClick={() => sheet.open("chart")}
        />
        {active.visual?.visual.kind === "diagram" && <Tool icon={INSERT_ICONS.diagram} label="Editar diagrama" active onClick={() => sheet.open("diagram")} />}
        {active.callout && (
          <ActionMenu
            portal
            label={`Clase de recuadro: ${KB_CALLOUTS[active.callout].label}`}
            triggerLabel="Recuadro"
            items={[
              ...(Object.keys(KB_CALLOUTS) as KbCalloutKind[]).map((kind) => ({
                key: kind, label: KB_CALLOUTS[kind].label, icon: kind === active.callout ? Tick02Icon : INSERT_ICONS.callout, onSelect: () => sheet.run(setCallout(kind)),
              })),
              { key: "none", label: "Quitar recuadro", icon: Delete02Icon, onSelect: () => sheet.run(setCallout(null)) },
            ]}
          />
        )}
        <ActionMenu
          portal
          label="Insertar"
          triggerLabel="Insertar"
          menuClassName="w-60"
          items={[
            ...KB_INSERTS.filter((item) => ["callout", "diagram", "quote", "code", "rule", "icon"].includes(item.key)).map((item) => ({
              key: item.key, label: item.label, icon: INSERT_ICONS[item.key], disabled: item.key === "diagram" ? !sheet.can(insertRule) : Boolean(item.command) && !sheet.can(item.command!), onSelect: () => sheet.insert(item.key),
            })),
            { key: "inline-code", label: "Código en la línea", icon: CodeIcon, onSelect: mark("code") },
          ]}
        />
      </div>
    </div>
  );
}
