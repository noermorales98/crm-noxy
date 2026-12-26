"use client";

import { useId, useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { KbDialog } from "@/src/components/kb/KbDialog";
import PageIcon from "@/src/components/kb/PageIcon";
import { Button, Segmented } from "@/src/components/ui";
import {
  DEFAULT_ICON_BG, DEFAULT_ICON_COLOR, KB_COLOR_PRESETS, getHugeIconComponent, searchHugeIcons, toHugeIconValue, type KbIconSelection,
} from "@/src/lib/kb-icons";

const EMOJIS = [
  "📝", "📄", "📋", "📊", "📈", "📉", "💡", "⚡", "🎯", "🚀", "🔑", "🔒", "🔓",
  "👤", "👥", "🤝", "💼", "🏢", "📅", "📆", "⏰", "📌", "🗂️", "📂", "📁",
  "✅", "❌", "⚠️", "💰", "💵", "📦", "🎁", "🏆", "🌟", "⭐", "✨", "🎨",
  "🔧", "⚙️", "🛠️", "🔬", "🧪", "💻", "📱", "📚", "🗺️", "🎭", "📡", "🏗️",
];
const PAGE = 64;

type Props = {
  currentEmoji: string;
  currentIconColor: string | null;
  currentIconBg: string | null;
  isFolder?: boolean;
  onSelect: (selection: KbIconSelection) => void;
  onClose: () => void;
};

/** Primero se elige el dibujo; el color va después. Nada se guarda hasta «Usar este icono». */
export default function KbIconPicker({ currentEmoji, currentIconColor, currentIconBg, isFolder = false, onSelect, onClose }: Props) {
  const id = useId();
  const [tab, setTab] = useState<"emoji" | "icon">(currentEmoji.startsWith("icon:") ? "icon" : "emoji");
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(PAGE);
  const [emoji, setEmoji] = useState(currentEmoji);
  const [color, setColor] = useState(currentIconColor || DEFAULT_ICON_COLOR);
  const [background, setBackground] = useState(currentIconBg || DEFAULT_ICON_BG);
  const names = useMemo(() => searchHugeIcons(query, count, 0), [query, count]);

  const cell = (selected: boolean) =>
    `flex h-11 items-center justify-center rounded-control outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus ${selected ? "bg-nav-active ring-1 ring-action-ink" : ""}`;

  return (
    <KbDialog
      open
      onClose={onClose}
      title={isFolder ? "Icono de la carpeta" : "Icono de la página"}
      className="sm:max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={() => { onSelect({ emoji: "", iconColor: color, iconBg: background }); onClose(); }}>Quitar icono</Button>
          <Button onClick={() => { onSelect({ emoji, iconColor: color, iconBg: background }); onClose(); }}>Usar este icono</Button>
        </>
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <PageIcon emoji={emoji} iconColor={color} iconBg={background} isFolder={isFolder} size={28} block />
        <Segmented label="Tipo de icono" value={tab} onChange={(value) => setTab(value as "emoji" | "icon")} options={[{ value: "emoji", label: "Emojis" }, { value: "icon", label: "Iconos" }]} />
      </div>

      {tab === "emoji" ? (
        <div role="group" aria-label="Emojis" className="grid grid-cols-7 gap-1 sm:grid-cols-9">
          {EMOJIS.map((item) => (
            <button key={item} type="button" aria-label={item} aria-pressed={emoji === item} onClick={() => setEmoji(item)} className={`${cell(emoji === item)} text-xl`}>{item}</button>
          ))}
        </div>
      ) : (
        <>
          <label htmlFor={id} className="mb-1 block text-sm font-medium">Buscar (en inglés: «mail», «user», «star»)</label>
          <input id={id} type="search" value={query} onChange={(event) => { setQuery(event.target.value); setCount(PAGE); }} className="crm-input mb-2 w-full" />
          <div role="group" aria-label="Iconos" className="grid max-h-60 grid-cols-7 gap-1 overflow-y-auto overscroll-contain p-0.5 sm:grid-cols-9">
            {names.map((name) => {
              const icon = getHugeIconComponent(name);
              if (!icon) return null;
              const value = toHugeIconValue(name);
              return (
                <button key={name} type="button" title={name} aria-label={name} aria-pressed={emoji === value} onClick={() => setEmoji(value)} className={cell(emoji === value)}>
                  <HugeiconsIcon icon={icon as never} size={19} />
                </button>
              );
            })}
            {names.length >= count && (
              <button type="button" onClick={() => setCount((n) => n + PAGE)} className="col-span-full min-h-11 rounded-control text-sm font-medium outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus">Ver más</button>
            )}
          </div>
          {names.length === 0 && <p className="py-4 text-center text-sm text-text-secondary">No hay iconos con ese nombre.</p>}
        </>
      )}

      <fieldset className="mt-5 border-t border-line pt-4">
        <legend className="float-left mb-2 w-full text-sm font-medium">Color</legend>
        <div className="clear-both flex flex-wrap gap-1.5">
          {KB_COLOR_PRESETS.map((preset) => {
            const selected = color === preset.iconColor && background === preset.iconBg;
            return (
              <button
                key={preset.label}
                type="button"
                aria-label={preset.label}
                title={preset.label}
                aria-pressed={selected}
                onClick={() => { setColor(preset.iconColor); setBackground(preset.iconBg); }}
                className={`flex size-11 items-center justify-center rounded-control border-2 outline-none focus-visible:ring-2 focus-visible:ring-focus lg:size-10 ${selected ? "border-action-ink" : "border-transparent"}`}
                style={{ backgroundColor: preset.iconBg }}
              >
                <span className="size-3 rounded-full" style={{ backgroundColor: preset.iconColor }} />
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex gap-4">
          {([["Dibujo", color, setColor], ["Fondo", background, setBackground]] as const).map(([label, value, set]) => (
            <label key={label} className="flex min-h-11 items-center gap-2 text-sm">
              {label}
              <input type="color" value={value} onChange={(event) => set(event.target.value)} className="h-11 lg:h-10 w-12 cursor-pointer rounded border border-line bg-transparent p-0.5" />
            </label>
          ))}
        </div>
      </fieldset>
    </KbDialog>
  );
}
