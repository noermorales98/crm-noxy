"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { input as inputCls } from "@/src/lib/crm-ui";
import { matchesText } from "@/src/lib/vault-ui";

export type SearchOption = { id: string; name: string };

type SearchSelectProps = {
  id: string;
  options: SearchOption[];
  /** Id elegido; vacío si no hay ninguno. */
  value: string;
  onChange: (id: string) => void;
  /** Lo que se lee cuando no hay nada elegido. */
  none: string;
  describedBy?: string;
};

/** Elegir uno de una lista larga escribiendo parte de su nombre. Solo valen los de la lista. */
export function SearchSelect({ id, options, value, onChange, none, describedBy }: SearchSelectProps) {
  /** Lo escrito mientras se busca; `null` cuando se enseña lo elegido. */
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const chosen = options.find((option) => option.id === value);
  const results = text ? options.filter((option) => matchesText(text, option.name)) : options;

  const reset = () => {
    setText(null);
    setOpen(false);
    setActive(-1);
  };
  const choose = (option: SearchOption) => {
    onChange(option.id);
    reset();
  };
  /** Al salir, un nombre escrito entero cuenta como elegido; con dos iguales no se adivina. */
  const leave = () => {
    const typed = text?.trim();
    const same = typed ? options.filter((option) => option.name.trim().localeCompare(typed, "es", { sensitivity: "base" }) === 0) : [];
    if (same.length === 1 && same[0].id !== value) onChange(same[0].id);
    reset();
  };
  const move = (step: number) => {
    if (results.length === 0) return;
    const next = active < 0 ? (step > 0 ? 0 : results.length - 1) : (active + step + results.length) % results.length;
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (open) move(event.key === "ArrowDown" ? 1 : -1);
      else setOpen(true);
    } else if (open && event.key === "Escape") {
      // Cierra solo la lista: que el Esc no llegue a la ventana.
      event.preventDefault();
      event.stopPropagation();
      reset();
    } else if (open && event.key === "Enter") {
      // Con la lista abierta, Intro elige; nunca envía el formulario a medias.
      event.preventDefault();
      const option = results[active] ?? (text && results.length === 1 ? results[0] : undefined);
      if (option) choose(option);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && leave()}>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${id}-option-${active}` : undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          placeholder={none}
          value={text ?? chosen?.name ?? ""}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setText(event.target.value);
            // Borrar todo el nombre es quitar lo elegido.
            if (!event.target.value) onChange("");
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className={`${inputCls} truncate pr-11`}
        />
        {value ? (
          <button
            type="button"
            aria-label={`Quitar ${chosen?.name ?? "lo elegido"}`}
            onClick={() => {
              onChange("");
              reset();
              inputRef.current?.focus();
            }}
            className="absolute right-0 top-0 flex size-11 items-center justify-center rounded-control text-text-secondary hover:text-text-primary lg:size-10"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
          </button>
        ) : (
          <HugeiconsIcon icon={ArrowDown01Icon} size={16} aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-text-secondary lg:right-3" />
        )}
      </div>
      {/* Dentro del formulario y no flotando: así no la recorta la ventana. */}
      {open && results.length > 0 && (
        <ul ref={listRef} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} onMouseDown={(event) => event.preventDefault()} className="max-h-48 overflow-y-auto overscroll-contain rounded-surface border border-line bg-surface-elevated p-1">
          {results.map((option, index) => (
            <li
              key={option.id}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={option.id === value}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(option)}
              className={`flex min-h-11 cursor-pointer items-center rounded-control px-2.5 py-1 text-sm text-text-primary lg:min-h-10 ${index === active ? "bg-nav-hover" : ""} ${option.id === value ? "font-semibold" : ""}`}
            >
              <span className="truncate">{option.name}</span>
            </li>
          ))}
        </ul>
      )}
      {open && results.length === 0 && <p role="status" className="text-sm text-text-secondary">{text ? `Nada coincide con «${text}».` : "Todavía no hay ninguno."}</p>}
    </div>
  );
}
