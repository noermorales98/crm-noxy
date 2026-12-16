"use client";

// Marcas (cuentas) dentro del menú de la tarjeta del pie de la sidebar: la actual con palomita, un clic cambia,
// buscador si hay más de 5 y «Nueva marca» con su nombre en línea. Usa el mismo cambio de cuenta que el selector de siempre.
import { useEffect, useState, type FormEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import OrgMark from "@/src/components/org/OrgMark";
import { useOrgSwitch } from "@/src/components/org/useOrgSwitch";

const ITEM =
  "flex min-h-11 w-full items-center gap-2.5 rounded-control px-2 text-left text-sm text-text-primary outline-none transition-colors duration-150 hover:bg-nav-hover focus-visible:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60 motion-reduce:transition-none lg:min-h-9";

export default function SidebarBrandList({ onDone }: { onDone: () => void }) {
  const { orgs, busy, error, load, switchTo, create } = useOrgSwitch();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    if (!orgs) void load();
  }, [orgs, load]);

  const list = (orgs ?? []).filter((org) => org.name.toLowerCase().includes(query.trim().toLowerCase()));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) void create(name.trim());
  };

  return (
    <div>
      <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-text-secondary">Tus marcas</p>
      {(orgs?.length ?? 0) > 5 && (
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar marca"
          aria-label="Buscar marca"
          className="mx-1 mb-1 h-9 w-[calc(100%-0.5rem)] rounded-control border border-line bg-transparent px-2.5 text-sm text-text-primary outline-none placeholder:text-text-placeholder"
        />
      )}
      <div className="max-h-64 overflow-y-auto">
        {!orgs && !error && <p className="px-2.5 py-2 text-sm text-text-secondary" role="status">Cargando…</p>}
        {list.map((org) => (
          <button
            key={org.id}
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => (org.current ? onDone() : void switchTo(org.id))}
            className={ITEM}
          >
            <OrgMark brandColor={org.brandColor} brandIcon={org.brandIcon} name={org.name} size={24} />
            <span className="min-w-0 flex-1 truncate">{org.name}</span>
            {org.current && <HugeiconsIcon icon={Tick02Icon} size={15} aria-hidden="true" className="shrink-0" />}
          </button>
        ))}
      </div>
      {creating ? (
        <form onSubmit={submit} className="flex items-center gap-1 px-1 py-1">
          <label className="sr-only" htmlFor="new-brand-name">Nombre de la nueva marca</label>
          <input
            id="new-brand-name"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nombre de la marca"
            maxLength={120}
            className="min-h-11 min-w-0 flex-1 rounded-control bg-nav-hover px-2 text-sm text-text-primary outline-none placeholder:text-text-placeholder focus-visible:ring-2 focus-visible:ring-focus lg:min-h-9"
          />
          <button type="submit" disabled={busy || !name.trim()} className="min-h-11 rounded-control px-3 text-sm font-semibold text-action-ink outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 lg:min-h-9">
            {busy ? "Creando…" : "Crear"}
          </button>
        </form>
      ) : (
        <button type="button" role="menuitem" onClick={() => setCreating(true)} className={`${ITEM} text-text-secondary-strong`}>
          <span className="grid size-6 shrink-0 place-items-center rounded-[8px] border border-dashed border-line">
            <HugeiconsIcon icon={Add01Icon} size={13} aria-hidden="true" />
          </span>
          Nueva marca
        </button>
      )}
      {error && <p role="alert" className="px-2.5 py-1.5 text-xs text-danger">{error}</p>}
    </div>
  );
}
