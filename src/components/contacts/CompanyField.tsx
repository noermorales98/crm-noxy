"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/src/components/ui";
import { input as inputCls } from "@/src/lib/crm-ui";
import { matchesText } from "@/src/lib/vault-ui";

export type CompanyOption = { id: string; name: string; hideContacts?: boolean };

type CompanyFieldProps = {
  id: string;
  text: string;
  /** Ficha con la que quedará enlazado; `null` si lo escrito es solo un nombre. */
  linked: CompanyOption | null;
  companies: CompanyOption[];
  load: "loading" | "ready" | "error";
  onRetry: () => void;
  onType: (text: string) => void;
  onPick: (company: CompanyOption) => void;
  create: boolean;
  onCreateChange: (create: boolean) => void;
};

/** Empresa del contacto: se escribe libre o se elige una ficha. Escribir un nombre no obliga a crear nada. */
export default function CompanyField({ id, text, linked, companies, load, onRetry, onType, onPick, create, onCreateChange }: CompanyFieldProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Con una ficha ya elegida se enseñan todas, para poder cambiarla sin borrar antes el texto.
  const results = linked ? companies : companies.filter((company) => matchesText(text, company.name));
  const shown = open && results.length > 0;

  const choose = (company: CompanyOption) => {
    setOpen(false);
    setActive(-1);
    onPick(company);
  };

  const move = (step: number) => {
    const next = active < 0 ? (step > 0 ? 0 : results.length - 1) : (active + step + results.length) % results.length;
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (shown) move(event.key === "ArrowDown" ? 1 : -1);
      else setOpen(true);
    } else if (shown && event.key === "Escape") {
      // Cierra solo la lista: que el Esc no llegue a la ventana.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (shown && event.key === "Enter" && results[active]) {
      event.preventDefault();
      choose(results[active]);
    }
  };

  return (
    <div className="flex flex-col gap-1.5" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <label htmlFor={id} className="text-sm font-semibold text-text-primary">Empresa (opcional)</label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          value={text}
          maxLength={190}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            onType(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={shown}
          aria-controls={shown ? `${id}-list` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={shown && results[active] ? `${id}-option-${active}` : undefined}
          aria-describedby={`${id}-help`}
          placeholder="Escribe o elige una empresa"
          autoComplete="off"
          className={`${inputCls} pr-12`}
        />
        {text && (
          <button
            type="button"
            aria-label="Quitar la empresa"
            onClick={() => {
              onType("");
              setOpen(false);
              inputRef.current?.focus();
            }}
            className="absolute right-0 top-0 flex size-11 lg:size-10 items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Dentro del formulario y no flotando: así no lo recorta la ventana. */}
      {shown && (
        <ul ref={listRef} id={`${id}-list`} role="listbox" aria-label="Empresas" onMouseDown={(event) => event.preventDefault()} className="max-h-48 overflow-y-auto overscroll-contain rounded-surface border border-line bg-surface-elevated p-1">
          {results.map((company, index) => (
            <li
              key={company.id}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={company.id === linked?.id}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(company)}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 py-1 text-sm text-text-primary ${index === active ? "bg-nav-hover" : ""} ${company.id === linked?.id ? "font-semibold" : ""}`}
            >
              <span className="truncate">{company.name}</span>
              {company.hideContacts && <span className="shrink-0 text-xs font-normal text-text-secondary">contactos ocultos</span>}
            </li>
          ))}
        </ul>
      )}

      <p id={`${id}-help`} role="status" className="text-xs text-text-secondary">
        {!text.trim()
          ? "Puedes escribir cualquier nombre: no hace falta que exista en Empresas."
          : linked
            ? "Enlazado con su ficha de Empresas."
            : create
              ? "Se creará una ficha nueva en Empresas con este nombre."
              : "Se guarda solo el nombre, sin crear una ficha."}
      </p>
      {linked?.hideContacts && <p className="rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">Esta empresa tiene sus contactos ocultos: este contacto no saldrá en la lista. Puedes mostrarlos desde Empresas.</p>}
      {text.trim() && !linked && load === "ready" && (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-text-primary lg:min-h-10">
          <input type="checkbox" checked={create} onChange={(event) => onCreateChange(event.target.checked)} className="size-4 accent-action-ink" />
          Crear también la ficha en Empresas
        </label>
      )}
      {load === "error" && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
          <span>No se pudo cargar la lista de empresas. Puedes escribir el nombre igualmente.</span>
          <Button size="sm" variant="outline" onClick={onRetry}>Reintentar</Button>
        </div>
      )}
    </div>
  );
}
