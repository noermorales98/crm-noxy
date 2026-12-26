"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { ContactAvatar } from "@/src/components/ui/EntityIcon";
import { matchesText, type VaultClient } from "@/src/lib/vault-ui";

const MAX = 8;

/** Salta de un cliente a otro sin volver a la lista. Flechas, Intro y Escape como en cualquier buscador con lista. */
export default function VaultClientSearch({ clients, currentId }: { clients: VaultClient[]; currentId: string }) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => clients.filter((client) => client.id !== currentId && matchesText(query, client.name, client.company)), [clients, currentId, query]);
  const results = matches.slice(0, MAX);
  const optionId = (index: number) => `${id}-option-${index}`;

  function choose(client: VaultClient) {
    setOpen(false);
    setQuery("");
    router.push(`/boveda/${client.id}`);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && open) {
      // Primero cierra la lista; con la lista cerrada, Escape borra el texto como en cualquier campo de búsqueda.
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(0);
      } else if (results.length > 0) {
        setActive((current) => (current + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
      }
    } else if (event.key === "Enter" && open && results[active]) {
      event.preventDefault();
      choose(results[active]);
    }
  }

  return (
    <div
      className="relative w-full max-w-sm"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label className="flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface-elevated px-3 focus-within:border-text-secondary-strong lg:min-h-10">
        <HugeiconsIcon icon={Search01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary-strong" />
        <input
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? optionId(active) : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Ir a otro cliente…"
          aria-label="Ir a otro cliente de la Bóveda"
          autoComplete="off"
          className="min-w-0 flex-1 border-none bg-transparent text-sm text-text-primary outline-none! placeholder:text-text-secondary focus:outline-none!"
        />
      </label>
      <div
        hidden={!open}
        // Sin esto, pulsar la lista quitaría el foco del campo y la cerraría antes del clic.
        onMouseDown={(event) => event.preventDefault()}
        className="crm-floating-menu absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-surface border border-line bg-surface-elevated py-1"
      >
        <ul id={`${id}-list`} role="listbox" aria-label="Clientes">
          {results.map((client, index) => (
            <li
              key={client.id}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(client)}
              className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1 text-sm text-text-primary ${index === active ? "bg-nav-hover" : ""}`}
            >
              <ContactAvatar />
              <span className="min-w-0 truncate">{client.name}</span>
            </li>
          ))}
        </ul>
        <p role="status" className={results.length === 0 || matches.length > MAX ? "px-3 py-2 text-sm text-text-secondary" : "sr-only"}>
          {!open ? "" : results.length === 0 ? "Ningún cliente coincide" : matches.length > MAX ? `${MAX} de ${matches.length}. Escribe para afinar.` : `${results.length} resultados`}
        </p>
      </div>
    </div>
  );
}
